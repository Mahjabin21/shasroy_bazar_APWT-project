# How we test

| Kind | What it proves | Where | Runs in CI |
| --- | --- | --- | --- |
| Unit | One service follows its rules. No database | `shasroy-bazar/src/**/*.spec.ts` | Yes |
| Integration | Real requests with a real database, attacks included | `shasroy-bazar/test/*.e2e-spec.ts` | Yes |
| API audit | The whole backend, rule by rule (FR numbers) | `shasroy-bazar/test/api` | No, run before a release |
| Load | How many users one computer can serve | `shasroy-bazar/test/load` | No |
| Browser | The pages work for a real person | By hand, steps below | No |

## Commands

Backend, inside `shasroy-bazar`:

```bash
npm run lint
npm run build
npm test                # unit
npm run migration:run   # tables for the next line
npm run test:e2e        # integration, needs PostgreSQL and .env
```

The integration tests delete the people they create. They still use the database in your `.env`, so do not point it at a database that matters.

Frontend, inside `shasroy-bazar-frontend`:

```bash
npm run lint
npm run build
npx tsc --noEmit
```

API audit (Linux, macOS or Git Bash, needs `psql`). It deletes and creates its own test database:

```bash
npm run build && bash test/api/run-audit.sh results.json
```

## What to test

- The normal way, then the wrong ways: empty, too long, wrong type, not logged in, wrong role, someone else's data.
- The same request twice at the same moment, for anything that creates, pays or counts.
- The other service is down: email or payment.
- A bug first gets a test that fails, then the fix. The test stays.

## Browser check for registration

1. Open http://localhost:3001/register and send the empty form: every field shows its message.
2. Fill it in and press Continue. Without the EmailJS settings, the newest file in `shasroy-bazar/dev-mails` has the code.
3. Type a wrong code: the page shows the tries left.
4. Wait for "Send a new code", use it, and check that only the new code works.
5. Finish, then log in with the mobile number and PIN.

## Load test

Only against your own computer. The script refuses any other address. Start small and go up. The commands are at the top of `test/load/registration.load.mjs`.

Result on 27 December 2026. Backend, PostgreSQL and the test itself shared 2 processor cores, and emails were saved to a folder:

| Users at once | Register per second | Average | P95 | P99 | Errors |
| --- | --- | --- | --- | --- | --- |
| 1 | 12.9 | 78 ms | 89 ms | 117 ms | 0% |
| 5 | 28.1 | 176 ms | 232 ms | 295 ms | 0% |
| 10 | 28.5 | 338 ms | 465 ms | 644 ms | 0% |
| 25 | 29.6 | 836 ms | 1379 ms | 1487 ms | 0% |
| 50 | 29.8 | 1625 ms | 2348 ms | 3108 ms | 0% |
| 100 | 30.3 | 3239 ms | 3428 ms | 6106 ms | 0% |

P95 means that 95 of 100 requests were at least this fast. The limit is about 30 per second, because hashing a PIN safely needs a lot of processor work. Login has the same limit. These numbers say nothing about a hosted server: test again there.
