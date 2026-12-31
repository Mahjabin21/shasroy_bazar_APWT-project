# How we test

| Kind | What it proves | Where | Runs in CI |
| --- | --- | --- | --- |
| Unit | One service follows its rules. No database | `shasroy-bazar/src/**/*.spec.ts` | Yes |
| Unit, frontend | PIN rules, cart and error messages | `shasroy-bazar-frontend/src/**/*.test.ts` | Yes |
| Integration | Real requests with a real database, attacks included | `shasroy-bazar/test/*.e2e-spec.ts` | Yes |
| API audit | The whole backend, rule by rule (FR numbers) | `shasroy-bazar/test/api` | No, run before a release |
| Load | How many users one computer can serve | `shasroy-bazar/test/load` | No |
| Docker | The images build, start together, and a customer can log in | `.github/workflows/ci.yml`, job `images` | Yes |
| Browser | The pages work for a real person | By hand, steps below | No |

## CI

GitHub runs `.github/workflows/ci.yml` on every push and on every Pull Request to `main`:

| Job | What it does | When |
| --- | --- | --- |
| `frontend` | Install, lint, test, build, type check | Every push and Pull Request |
| `backend` | Install, lint, type check, build, test, migrations, integration tests | Every push and Pull Request |
| `images` | Builds the Docker images, checks them, starts the project and logs in | After `frontend` and `backend` pass |
| `deploy` | Tells Render and Vercel to put the new version online | Only on `main`, after `images` passes |

A failing job stops the ones after it.

### Automatic deployment

Only this pipeline may deploy, so a failing check always blocks the deployment. Set it up once, after both hosts work (`HOSTING.md`):

1. **Render:** Settings > Auto-Deploy: **Off**. Copy the **Deploy Hook** link.
2. **Vercel:** Settings > Git > Deploy Hooks: make one for the branch `main` and copy its link. `vercel.json` already stops Vercel from deploying by itself.
3. **GitHub:** Settings > Secrets and variables > Actions. Save the links as `RENDER_DEPLOY_HOOK` and `VERCEL_DEPLOY_HOOK`.

Anyone who has a link can start a deployment, so never put one in Git, in a chat or in a screenshot. Until both are saved, the job shows a warning and deploys nothing.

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
npm test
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

### Orders for one popular product

`test/load/orders.load.mjs` sends more orders than there is stock, and checks that the number sold is exactly the stock. It needs a seeded database with "test" in its name.

Result on 28 December 2026. Backend, PostgreSQL and the test itself shared 4 processor cores. Half of the requests got an order (201), the other half "Insufficient stock" (400), as planned:

| Customers at once | Requests | Requests per second | Average | P95 | P99 | Errors | Stock | Sold |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 20 | 70.1 | 14 ms | 22 ms | 27 ms | 0% | 10 | 10 |
| 5 | 40 | 117.6 | 42 ms | 91 ms | 99 ms | 0% | 20 | 20 |
| 10 | 80 | 145.4 | 68 ms | 266 ms | 435 ms | 0% | 40 | 40 |
| 25 | 200 | 174.8 | 140 ms | 266 ms | 277 ms | 0% | 100 | 100 |
| 50 | 400 | 205.8 | 237 ms | 399 ms | 457 ms | 0% | 200 | 200 |
| 100 | 800 | 197.6 | 494 ms | 806 ms | 924 ms | 0% | 400 | 400 |

Above 25 customers the speed stays near 200 per second: orders for the same product wait in one line, which is what keeps the stock right.
