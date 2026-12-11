# FR audit tests (API + database)

`fr-audit.e2e.mjs` checks FR-01 … FR-71 (Release 1, pickup only) with real HTTP
calls and verifies the database after each step with SQL. `run-audit.sh` runs it
against a **dedicated test database that it drops and recreates every time**.

> Never point it at your real database. The runner refuses any database name
> that does not contain `test`, and the harness refuses to run otherwise.

## Run

```bash
npm install
npm run build
# PostgreSQL connection for the TEST database (defaults shown)
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGPASSWORD=postgres
export TEST_DB=shasroy_bazar_audit_test   # dropped and recreated!
export PORT=3100
bash test/api/run-audit.sh audit-results.json audit-app.log
```

The output lists every check as PASS/FAIL and writes all results to the JSON
file. The harness seeds one administrator (`admin@audit.test` / `Admin@12345`)
directly in the test database because there is no admin sign-up API.

Other tests:

```bash
npm test            # unit tests (vitest)
npm run test:e2e    # existing e2e test (uses the DB settings in .env)
```
