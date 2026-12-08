# Docker

Runs the full stack locally: PostgreSQL → backend → frontend (nginx). Requires Docker Desktop.

```bash
npm run docker:up      # docker compose up --build -d
```

| Service    | URL / port                                | Image / build                       |
| ---------- | ----------------------------------------- | ----------------------------------- |
| `frontend` | <http://localhost:8080>                   | `apps/frontend/Dockerfile` (nginx)  |
| `backend`  | <http://localhost:3001/api/health>        | `apps/backend/Dockerfile` (Node 24) |
| `db`       | `localhost:54322` (`postgres`/`postgres`) | `postgres:17-alpine`                |

All ports are bound to `127.0.0.1` only.

| Command                   | Description                                                      |
| ------------------------- | ---------------------------------------------------------------- |
| `npm run docker:logs`     | Follow logs                                                      |
| `npm run docker:down`     | Stop (database volume kept)                                      |
| `npm run docker:reset-db` | Stop and **delete** the database volume (re-seeded on next `up`) |

## How it works

- `docker/db/init.sh` runs once on an empty volume: runs `supabase/local/emulate_supabase.sql`
  (Supabase's roles and a minimal `auth` schema), applies migrations and seeds, and fails if any
  `supabase/tests/verify_*.sql` reports a failed check.
- Startup order uses health checks: `db` healthy → `backend` healthy (`/api/health` = 200) → `frontend`.
- `docker/frontend/nginx.conf` serves the SPA and proxies `/api/` to `backend:3001`.
- Both Dockerfiles use the repository root as build context (npm workspaces need the root lockfile).
- The backend container runs as the non-root `node` user with production dependencies only.
- The Compose project name is fixed (`learning-tracker`) because the folder name is not ASCII.

## Configuration

Optional root `.env` (git-ignored): `FRONTEND_PORT`, `BACKEND_PORT`, `DB_PORT`, `POSTGRES_PASSWORD`,
`LOG_LEVEL`, `CORS_ORIGINS`. To use Supabase instead of the local database set `DATABASE_URL` and
`DATABASE_SSL=true` (the `db` container still starts but is unused). Sign-in needs a real Supabase
project: set `SUPABASE_URL` (default `http://localhost` — authenticated endpoints then fail).

## Status

The configuration is validated (`docker compose config`), but a full `docker compose up` has not yet
been verified on the development machine (Docker Desktop engine was not starting).
