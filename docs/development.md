# Development

## Requirements

- Node.js 22.18+ (developed on Node 24) — required for running TypeScript directly in the backend.
- npm.
- A Supabase project (or Docker for a local database, see [docker.md](docker.md)).

## First-time setup

```bash
npm install
cp apps/backend/.env.example apps/backend/.env   # fill in DATABASE_URL and SUPABASE_URL
npm run db:setup                                 # create tables + seed (safe to repeat)
# optional, for sign-in: apps/frontend/.env.local — see auth.md#setup-once-per-supabase-project
npm run dev
```

- Frontend: <http://localhost:5173> (home screen shows backend + database status)
- Backend: <http://localhost:3001/api/health>

## Scripts (root)

| Command                                | Description                                              |
| -------------------------------------- | -------------------------------------------------------- |
| `npm run dev`                          | Backend + frontend together; Ctrl+C stops both           |
| `npm run dev:frontend` / `dev:backend` | One app only                                             |
| `npm run build`                        | Production build of both apps                            |
| `npm run start:backend`                | Run the built backend                                    |
| `npm run db:setup`                     | Apply migrations + seed + verification to `DATABASE_URL` |
| `npm run typecheck`                    | TypeScript, all workspaces                               |
| `npm run lint` / `lint:fix`            | ESLint                                                   |
| `npm run format` / `format:check`      | Prettier                                                 |
| `npm test`                             | All tests (`test:frontend` / `test:backend` for one app) |
| `npm run check`                        | Everything above — must pass before every commit         |
| `npm run docker:up` / `docker:down`    | Docker Compose stack                                     |

`npm run dev` is implemented by `scripts/dev.mjs` (no extra dependencies). On Windows it stops the
child process trees with `taskkill /T`.

## Environment variables

| File                       | Purpose                           | Details                                  |
| -------------------------- | --------------------------------- | ---------------------------------------- |
| `apps/backend/.env`        | Server secrets and settings       | [backend.md](backend.md#configuration)   |
| `apps/frontend/.env.local` | Optional frontend settings        | [frontend.md](frontend.md#configuration) |
| `.env` (root)              | Optional Docker Compose overrides | [docker.md](docker.md)                   |

All `.env*` files are git-ignored except `.env.example`.

## Code style

- TypeScript strict mode everywhere; ESLint (`eslint.config.js`) + Prettier (`.prettierrc.json`).
- Imports use explicit `.ts` extensions (required by Node type stripping in the backend).
- Code and identifiers in English; UI text in Hebrew.
