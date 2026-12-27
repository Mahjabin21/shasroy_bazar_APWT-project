# Project rules and architecture

For everyone who changes this repository, people and AI assistants. See also [TESTING.md](TESTING.md) and [SECURITY.md](SECURITY.md).

Next.js has its own notes in `shasroy-bazar-frontend/AGENTS.md`. Next.js writes that file, so do not edit it.

## What is where

| Folder | What | Port |
| --- | --- | --- |
| `shasroy-bazar` | Backend: NestJS, TypeORM, PostgreSQL | 3000 |
| `shasroy-bazar-frontend` | Frontend: Next.js, React, Tailwind, Axios | 3001 |

A request travels like this:

`page (frontend) -> controller -> DTO checks -> guards (login, role) -> service -> entity -> PostgreSQL`

- **Controller**: only receives the request and calls the service.
- **DTO**: says which fields are allowed and checks them. Unknown fields are refused.
- **Service**: all business rules live here.
- **Entity**: one table. Tables change only through migrations.
- **Frontend**: shows the rules in a friendly way, but the backend always checks again.

Useful shared parts: `mail/` sends every email, `common/guards/` holds the login and role guards, and `components/Message.tsx` shows success and error messages.

## How a registration works

1. `POST /auth/register` checks the form, keeps it in `pending_registrations` and emails a code. There is no account yet.
2. `POST /auth/register/verify` with the right code creates the user.
3. `POST /auth/register/resend` sends a new code. The old one stops working.

Forms that are never finished are deleted after about an hour.

## Rules

1. Read the code around your change first, and follow its style.
2. One task, one branch, one Pull Request. Change only what the task needs.
3. Never push to `main`, never force push, and never delete someone else's commits.
4. Changed an entity? Add the migration in the same Pull Request. Never edit a migration that is already merged.
5. Never commit `.env`, passwords, keys or real people's data. New settings go into `.env.example` without a value.
6. Every new endpoint needs a DTO, and a guard unless it is open on purpose. Say why in a comment.
7. When several requests can change the same row, use a transaction and a lock.
8. Error messages tell people what to do next. They never show internal details.
9. Do not add a package if a few lines or an existing package can do it.
10. Never delete or weaken a test to make it pass.
11. Say only what you really tested. If something was not tested, write that.

## Before you open a Pull Request

- [ ] Lint, build and tests pass (commands in [TESTING.md](TESTING.md))
- [ ] New behaviour has a test, and so does every bug you fixed
- [ ] The checklist in [SECURITY.md](SECURITY.md) was checked for new endpoints
- [ ] Pages look right in light and dark, on desktop and phone
- [ ] README or `.env.example` updated if the setup changed
