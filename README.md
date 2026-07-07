# Ticketing System

A small Kanban-style ticket tracker. Registered users organize work into
teams and epics, create tickets, move them across a fixed five-column
workflow by drag and drop, and discuss them with comments.

The application is a **three-tier** system with clearly separated layers:

- **frontend/** — React single-page application (the user interface)
- **backend/** — Node.js + Express HTTP API (server-side logic)
- **db** — PostgreSQL database (persistent storage)

A **Mailpit** container captures verification emails during development.

## Tech stack

- **Database:** PostgreSQL 16
- **Backend:** Node.js 20, Express, `pg`, Argon2id password hashing
  (`@node-rs/argon2`), cookie sessions, Nodemailer (SMTP)
- **Frontend:** React 18, React Router, `@dnd-kit` for drag and drop, Vite
- **Runtime:** Docker Compose (database, backend, frontend, mail catcher)

## Prerequisites

- [Docker](https://www.docker.com/) with Docker Compose.

Nothing else needs to be installed on the host — no Node.js, no PostgreSQL.

## Running

From the repository root:

```bash
docker compose up --build
```

This one command:

1. Starts **PostgreSQL** and waits until it is ready.
2. Starts **Mailpit**, a local mail catcher (development only).
3. Builds and starts the **backend**, which automatically applies database
   **migrations** on startup (creates all tables). A fresh database starts
   **empty** — only the schema and migration metadata, no sample data.
4. Builds and starts the **frontend** (Vite dev server).

To stop, press `Ctrl+C`. To also remove containers and the database volume
(for a completely clean start), run:

```bash
docker compose down -v
```

## Where to go

- **Application:** http://localhost:5173
- **Mailpit (captured emails):** http://localhost:8025
- **Backend health check:** http://localhost:3000/health

## How to use

1. Open the app and **sign up** with an email address and a password
   (at least 8 characters).
2. Open **Mailpit** at http://localhost:8025 and click the verification link
   in the "Verify your email address" message. The link expires after 24
   hours and can be used once.
3. **Sign in** with your verified account.
4. Create **Teams**, then **Epics** inside a team, then **Tickets**.
5. On the **Board**, pick a team, create tickets, drag cards between the five
   columns to change their state, filter by type/epic, and search by title.
6. Click a card to open the **ticket detail** screen to edit fields, delete
   the ticket, or add and remove comments.

## Environment variables

Defaults are built in, so the app runs without any configuration. To
customize, copy `.env.example` to `.env` and adjust values:

```bash
cp .env.example .env
```

| Variable | Purpose |
|----------|---------|
| `POSTGRES_USER` | Database user. |
| `POSTGRES_PASSWORD` | Database password. |
| `POSTGRES_DB` | Database name. |
| `PORT` | Port the backend listens on (default `3000`, set in `docker-compose.yml`). |
| `DATABASE_URL` | Connection string the backend uses (composed from the `POSTGRES_*` values in `docker-compose.yml`). |
| `SMTP_HOST` | SMTP server host. Default `mailpit` (the local mail catcher). For real delivery, set `relay1.dataart.com`. |
| `SMTP_PORT` | SMTP port. Default `1025` (Mailpit). |
| `SMTP_SECURE` | `true` only for implicit-TLS ports such as 465; otherwise `false`. |
| `SMTP_USER` / `SMTP_PASS` | SMTP credentials, if the server requires them (empty for Mailpit). |
| `MAIL_FROM` | "From" address used on outgoing emails. |
| `PUBLIC_BASE_URL` | Frontend base URL used to build verification links in emails (default `http://localhost:5173`). |

**Development vs. production email:** by default all mail is captured by the
local Mailpit container, so nothing leaves your machine. For real delivery,
point `SMTP_HOST` (and the related `SMTP_*` variables) at a real SMTP relay
such as `relay1.dataart.com` — no code changes are required.

## Running tests

The backend has automated tests (Node's built-in test runner) covering the
key business rules: password hashing, case-insensitive unique emails,
delete-protection for referenced teams and epics, the "epic must belong to
the ticket's team" rule, `modifiedAt` behavior, and authentication guards.

The tests run inside the backend container against a **separate** database
(`ticketing_test`) on the same PostgreSQL server. That database is created,
migrated, and truncated automatically, so your development data is never
touched. (As a safeguard, the tests refuse to run unless `DATABASE_URL`
points at a database whose name ends with `_test`.)

Build the backend image once (or after changes), then run the tests:

```bash
docker compose build backend
docker compose run --rm \
  -e DATABASE_URL=postgres://ticketing:ticketing@db:5432/ticketing_test \
  backend npm test
```

`docker compose run` starts the `db` dependency automatically. The command
exits with a non-zero status if any test fails.

## Known issues

Minor, non-blocking issues are tracked in [KNOWN_ISSUES.md](KNOWN_ISSUES.md).
