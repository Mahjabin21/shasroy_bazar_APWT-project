#!/usr/bin/env bash
# Recreates the dedicated TEST database, starts the built API against it,
# runs the FR audit harness and stops the API.
# Usage: bash test/api/run-audit.sh <results.json> [logfile]
# Requires: a built app (npm run build) and a reachable PostgreSQL.
# NEVER point TEST_DB at a real project database: it is dropped and recreated.
set -euo pipefail
OUT=${1:-audit-results.json}
LOG=${2:-audit-app.log}
export PGHOST=${PGHOST:-127.0.0.1} PGPORT=${PGPORT:-5544} PGUSER=${PGUSER:-postgres} PGPASSWORD=${PGPASSWORD:-postgres}
TEST_DB=${TEST_DB:-shasroy_bazar_audit_test}
case "$TEST_DB" in *test*) ;; *) echo "TEST_DB must contain 'test'"; exit 2;; esac
PORT=${PORT:-3100}
psql -d postgres -qc "DROP DATABASE IF EXISTS $TEST_DB WITH (FORCE)"
psql -d postgres -qc "CREATE DATABASE $TEST_DB"
export DB_HOST=$PGHOST DB_PORT=$PGPORT DB_USERNAME=$PGUSER DB_PASSWORD=$PGPASSWORD DB_DATABASE=$TEST_DB
# tables come from the migrations; emails go to a temporary folder, never to a real inbox
npx typeorm migration:run -d dist/database/data-source.js > /dev/null
export MAIL_OUTBOX_DIR=$(mktemp -d) EMAILJS_PRIVATE_KEY= REGISTER_EMAILS_PER_HOUR=1000 REGISTER_TRIES_PER_MINUTE=1000
JWT_SECRET=${JWT_SECRET:-audit_test_jwt_secret_only_for_local_tests} PORT=$PORT \
  node dist/main.js > "$LOG" 2>&1 &
APP=$!
trap 'kill $APP 2>/dev/null || true; rm -rf "$MAIL_OUTBOX_DIR"' EXIT
for i in $(seq 1 60); do curl -sf "http://127.0.0.1:$PORT/" >/dev/null && break; sleep 1; done
PGDATABASE=$TEST_DB API_URL="http://127.0.0.1:$PORT" node test/api/fr-audit.e2e.mjs "$OUT"
