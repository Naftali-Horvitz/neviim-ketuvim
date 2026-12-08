# מעקב לימודי

A multi-user learning tracker: each user manages several independent trackers built from a shared
catalog of learning content (Tanakh, and later Mishnah, Talmud…) and their own custom content.
Hebrew-first, RTL, responsive.

> Status: F2 complete (full-stack monorepo + Tanakh catalog). Moving to the generic tracker —
> see the [design](docs/design/generic-learning-tracker.md). Features are added incrementally.

## Documentation

Detailed documentation for every area of the system is in [docs/](docs/README.md)
(architecture, frontend, backend, API, database, testing, Docker, Git workflow).

## Architecture

```text
Browser ──HTTP──▶ Frontend (React, Vite) ──/api──▶ Backend (Express) ──SQL──▶ Supabase PostgreSQL
```

- The **frontend** only talks to the backend REST API. It has no database access,
  no database credentials and no copy of the catalog.
- The **backend** owns all database access, validation, business logic and error handling.
- The **database** is the single source of truth for the catalog.

## Monorepo structure

```text
apps/
├── frontend/              # React + TypeScript + Vite
│   ├── src/
│   │   ├── app/           # App root + temporary backend status panel
│   │   ├── lib/api/       # REST client for our backend (the only data source)
│   │   ├── components/    # Shared UI components
│   │   ├── features/      # Feature modules (future)
│   │   └── styles/        # Design tokens and global styles
│   ├── public/
│   └── .env.example
└── backend/               # Node.js + TypeScript + Express
    ├── src/
    │   ├── app.ts         # Builds the Express app (no side effects; used by tests)
    │   ├── server.ts      # Entry point: config, DB pool, listen, shutdown
    │   ├── routes/        # URL → controller mapping
    │   ├── controllers/   # HTTP layer: parse/validate params, send responses
    │   ├── services/      # Business logic (+ catalog consistency validation)
    │   ├── repositories/  # All SQL
    │   ├── middleware/    # CORS, request logging, 404 + error handler
    │   ├── config/        # Env validation, logger, PostgreSQL pool
    │   └── types/         # DB interface, HTTP errors
    ├── test/              # API, DB and unit tests
    └── .env.example
packages/
└── shared/                # API contract types used by both apps (type-only, no runtime code)
supabase/
├── migrations/            # Schema (SQL), applied in filename order
├── seeds/                 # Idempotent data files, run in filename order
└── tests/verify_catalog.sql  # Read-only verification query for the SQL Editor
scripts/dev.mjs            # Runs frontend + backend together (no extra dependencies)
docker/                    # DB init script + nginx config (see docker-compose.yml)
```

## Requirements

- Node.js **22.18+** (developed on Node 24). The backend runs TypeScript directly
  using Node's built-in type stripping — no `ts-node`/`tsx` needed.
- npm (workspaces)

## Quick start

```bash
npm install
cp apps/backend/.env.example apps/backend/.env    # then fill in DATABASE_URL (see below)
npm run dev
```

- Frontend: <http://localhost:5173>
- Backend: <http://localhost:3001/api/health>

In development Vite proxies `/api` to the backend, so the browser uses a single origin.
The home screen shows whether the backend and the database are reachable.

## Run with Docker

Runs the full stack: PostgreSQL (migrations + seed applied automatically) → backend → frontend.
Requires Docker Desktop to be running.

```bash
npm run docker:up        # = docker compose up --build -d
```

| Service    | URL                                          |
| ---------- | -------------------------------------------- |
| Frontend   | <http://localhost:8080>                      |
| Backend    | <http://localhost:3001/api/health>           |
| PostgreSQL | `localhost:54322` (user/password `postgres`) |

| Command                   | Description                                                 |
| ------------------------- | ----------------------------------------------------------- |
| `npm run docker:logs`     | Follow logs of all containers                               |
| `npm run docker:down`     | Stop containers (database data is kept)                     |
| `npm run docker:reset-db` | Stop and delete the database volume (re-seeds on next `up`) |

- The database is initialised by `docker/db/init.sh` only on the **first** start of an empty
  volume. After changing a migration or the seed, run `npm run docker:reset-db` and start again.
- nginx serves the frontend and proxies `/api` to the backend (same origin, no CORS needed).
- Ports and settings can be overridden in a root `.env` file (git-ignored): `FRONTEND_PORT`,
  `BACKEND_PORT`, `DB_PORT`, `POSTGRES_PASSWORD`, `LOG_LEVEL`.
- To use Supabase instead of the local database, set `DATABASE_URL` and `DATABASE_SSL=true`
  in the root `.env`. (The local `db` container still starts but is unused.)

## Scripts (run from the root)

| Command                                    | Description                                              |
| ------------------------------------------ | -------------------------------------------------------- |
| `npm run dev`                              | Start backend + frontend together (Ctrl+C stops both)    |
| `npm run dev:frontend`                     | Start only the frontend (Vite)                           |
| `npm run dev:backend`                      | Start only the backend (auto-restart on change)          |
| `npm run build`                            | Production build of backend + frontend                   |
| `npm run build:backend` / `build:frontend` | Build one app                                            |
| `npm run db:setup`                         | Apply migrations + seed + verification to `DATABASE_URL` |
| `npm run start:backend`                    | Run the built backend (`apps/backend/dist`)              |
| `npm run typecheck`                        | TypeScript check of all workspaces                       |
| `npm run lint` / `lint:fix`                | ESLint (whole repo)                                      |
| `npm run format` / `format:check`          | Prettier                                                 |
| `npm test`                                 | All tests                                                |
| `npm run test:backend` / `test:frontend`   | Tests of one app                                         |
| `npm run check`                            | typecheck + lint + format + tests + build                |

## Backend API

All responses are JSON. Success: `{ "data": ... }`. Failure: `{ "error": { "code", "message" } }`.

| Endpoint                          | Description                                                  | Errors                                     |
| --------------------------------- | ------------------------------------------------------------ | ------------------------------------------ |
| `GET /api/health`                 | Backend + database status                                    | `503` (`status: "degraded"`) if DB is down |
| `GET /api/books`                  | All 34 books in traditional order                            | —                                          |
| `GET /api/books/:bookId/chapters` | Chapters of a book, by chapter number                        | `400` invalid id, `404` unknown book       |
| `GET /api/chapters/:sequence`     | Chapter by global sequence (1–742) + its book                | `400` invalid sequence, `404` out of range |
| `GET /api/catalog/stats`          | `totalBooks`, `neviimBooks`, `ketuvimBooks`, `totalChapters` | —                                          |

- IDs/sequences must be positive integers (`"12"`; not `"012"`, `"1.5"`, `"-1"`, `"abc"`).
- Unknown routes → `404`. Unexpected errors → generic `500` (details are only logged,
  never sent to the client).
- Every request is logged: method, path, status, duration.
- At startup the backend checks the catalog's consistency and logs the result.

## Environment variables

### Backend — `apps/backend/.env` (server-only, git-ignored)

| Variable               | Default                 | Description                                              |
| ---------------------- | ----------------------- | -------------------------------------------------------- |
| `DATABASE_URL`         | — (required)            | PostgreSQL connection string (no `sslmode` parameter)    |
| `DATABASE_SSL`         | `true`                  | TLS to the database. `false` only for a local database   |
| `DATABASE_SSL_CA_FILE` | —                       | Path to Supabase's CA cert for full certificate checking |
| `PORT`                 | `3001`                  | API port                                                 |
| `NODE_ENV`             | `development`           | `development` / `production` / `test`                    |
| `CORS_ORIGINS`         | `http://localhost:5173` | Comma-separated allowed browser origins (no `*`)         |
| `LOG_LEVEL`            | `info`                  | `debug` / `info` / `warn` / `error`                      |

Invalid or missing values stop the server at startup with a clear message.

### Frontend — `apps/frontend/.env.local` (optional)

| Variable               | Default                 | Description                                    |
| ---------------------- | ----------------------- | ---------------------------------------------- |
| `VITE_API_BASE_URL`    | empty (same-origin)     | Backend URL in production if on another domain |
| `DEV_API_PROXY_TARGET` | `http://localhost:3001` | Dev only: where Vite proxies `/api`            |

> ⚠️ `VITE_` variables are public (bundled into the browser). Never put database URLs,
> passwords or Supabase keys in the frontend. ESLint blocks importing database
> libraries into the frontend.

## Supabase setup (step by step)

### 1. Create a project

1. Sign in at <https://supabase.com/dashboard> → **New project**.
2. Choose a name, a **database password** (save it) and a region.

### Quickest way: `npm run db:setup`

After `apps/backend/.env` has a working `DATABASE_URL` (step 5 below), run from the root:

```bash
npm run db:setup
```

It applies every pending migration, then every file in `supabase/seeds/`, then every
`supabase/tests/verify_*.sql` — all in one
transaction (if anything fails, nothing is saved). Applied migrations are recorded in
`supabase_migrations.schema_migrations` (the Supabase CLI's table). It never drops or deletes
anything and is safe to run again. Steps 2–4 below are the manual alternative.

### 2. Apply the migration (create the tables)

1. **SQL Editor** → **New query**.
2. Paste the contents of `supabase/migrations/20261125000000_create_catalog.sql` → **Run**.

Run each migration once, in filename order.

### 3. Seed the catalog

1. For each file in `supabase/seeds/` (in filename order): new query → paste → **Run**.
   (Safe to run again — no duplicates.)

### 4. Verify

1. New query → paste `supabase/tests/verify_catalog.sql` → **Run**.
2. Every row must show `passed = true`.

### 5. Connect the backend

1. Dashboard → **Connect** → copy the **Session pooler** connection string
   (or the Direct connection, if your network supports IPv6).
2. Put it in `apps/backend/.env` as `DATABASE_URL`, replacing `[YOUR-PASSWORD]`.
   Remove any `?sslmode=...` suffix.
3. Optional (recommended for production): download the CA certificate
   (Dashboard → Database → Settings → SSL Configuration) and set `DATABASE_SSL_CA_FILE`.
   Without it the connection is encrypted but the server certificate is not verified.
4. `npm run dev` — the home screen should show
   **"השרת ומסד הנתונים מחוברים · 34 ספרים · 742 פרקים"**.

### Alternative: Supabase CLI

`npx supabase link --project-ref <ref>` then `npx supabase db push` applies the migrations;
`npm run db:setup` is the supported way to apply the seeds (`supabase/seeds/`).

## Database

| Table      | Contents                         | Access                         |
| ---------- | -------------------------------- | ------------------------------ |
| `books`    | 34 books (21 Neviim, 13 Ketuvim) | RLS enabled · public read-only |
| `chapters` | 742 chapters                     | RLS enabled · public read-only |

Constraints: foreign key `chapters.book_id → books.id`, unique `(book_id, chapter_number)`,
unique `global_sequence`, positive chapter numbers, valid `section`, unique slug/order.

Deterministic IDs (identical in every environment):

- `books.id` = `order_index` (1–34)
- `chapters.id` = `book_id * 1000 + chapter_number` (e.g. Psalms 23 → `22023`)
- `chapters.global_sequence` = 1–742, in book order

Security: `anon` / `authenticated` can only `SELECT`; insert/update/delete/truncate are
revoked. The catalog changes only through migrations/seed. The backend connects with the
database credentials from `DATABASE_URL`, which exist only on the server.

## Tests

```bash
npm test
```

- **Backend** (`apps/backend/test`):
  - `catalog.api.test.ts` — the real Express app over HTTP, real SQL, against an in-memory
    PostgreSQL (PGlite) loaded with the real migration + seed: books order/counts,
    chapters per book, sequence boundaries (1, 24/25, 742, 743), invalid ids/sequences, stats.
  - `catalog.db.test.ts` — schema, seed (34/21/13 books, 742 chapters, exact list),
    constraints, idempotent seed, RLS and revoked write privileges.
  - `health.test.ts` — health 200/503, 404/500 error bodies, no leaked details, CORS.
  - `validateCatalog.test.ts`, `params.test.ts`, `env.test.ts` — unit tests.
- **Frontend** (`apps/frontend/src`): API client (URLs, error handling, unreachable backend).

No Docker or Supabase account is needed for tests. They do **not** cover the `pg` driver's
network connection to a real Supabase project (SSL, pooler) — verify that manually with
step 5 above.

## Theming

Colors, typography, spacing and radius are CSS variables in
`apps/frontend/src/styles/tokens.css`. Dark mode follows the OS preference and can be
forced with `<html data-theme="dark">` or `data-theme="light"`.
