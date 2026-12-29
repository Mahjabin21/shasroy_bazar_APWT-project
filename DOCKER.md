# Run Shasroy Bazar with Docker

One command starts the database, the backend and the frontend. You need only **Docker Desktop** and this repository. Node.js and PostgreSQL do not have to be installed.

## Start

1. Start Docker Desktop and wait until it says it is running.
2. Stop anything that already uses ports **3000** or **3001** (for example `npm run start:dev` or `npm run dev` in another terminal).
3. In the repository folder:

```
docker compose up --build
```

The first time takes a few minutes. It is ready when the backend prints `Nest application successfully started`.

| Open | Address |
|---|---|
| Website | http://localhost:3001 |
| API docs (Swagger) | http://localhost:3000/api |

The backend brings the database tables up to date (`migration:run`) every time it starts.

## Demo accounts (once, for a new database)

In a second terminal, while the project is running:

```
docker compose exec backend sh -c "printenv | grep -E '^(PORT|DB_)' > .env && node scripts/db.mjs seed"
```

This adds the same demo accounts as `npm run db:seed` (see README.md). They are for your own computer only.

## Stop, start again, reset

| I want to... | Command |
|---|---|
| Stop (data is kept) | `Ctrl + C`, then `docker compose down` |
| Start again | `docker compose up` |
| Start after code changes | `docker compose up --build` |
| Delete the database and start empty | `docker compose down -v` |
| See the backend log | `docker compose logs -f backend` |

## Settings

- The backend uses `shasroy-bazar/.env.example` as its defaults, so a clean laptop works without a `.env` file.
- If `shasroy-bazar/.env` exists, its values win (for example the EmailJS settings). It is never copied into an image.
- The database connection always points at the Docker database, not at PostgreSQL on your laptop. Your own database is not touched.
- Without the EmailJS settings, registration emails are saved inside the backend container. Read them with `docker compose exec backend ls dev-mails`.
- The Docker database password is a local default and the database port is not opened outside Docker. Change it with `DOCKER_DB_PASSWORD` if you want, but do not reuse it anywhere real.

## Problems

| Problem | What to do |
|---|---|
| `port is already allocated` | Something else uses 3000 or 3001. Stop it and run the command again |
| The website shows errors at login | Wait until the backend has started, then refresh |
| `Docker Desktop is not running` | Start Docker Desktop first |
