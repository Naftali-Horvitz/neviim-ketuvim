# CLAUDE.md

Guidance for AI coding agents (and a quick orientation for people) working in this repository.

## Project

**מעקב לימודי** — a multi-user learning tracker (Hebrew, RTL). npm-workspaces monorepo:

- `apps/frontend` — React + TypeScript + Vite. Talks **only** to the backend REST API.
- `apps/backend` — Node.js + TypeScript + Express. The only component with database access.
- `packages/shared` — API contract types (type-only).
- `supabase/` — migrations, seed, verification SQL. The database is the source of truth.

Full documentation: [docs/README.md](docs/README.md).

Current direction: the app is being generalized from a Nevi'im/Ketuvim tracker into a generic
learning tracker. Follow [docs/design/generic-learning-tracker.md](docs/design/generic-learning-tracker.md)
and its phase plan (G0–G10). The current `books`/`chapters` tables and endpoints are legacy and will
be replaced; do not build new features on them.

## Commands (from the repository root)

```bash
npm run dev          # backend + frontend
npm run check        # typecheck + lint + format:check + tests + build — must pass before committing
npm test             # all tests
npm run db:setup     # apply migrations + seed to DATABASE_URL (non-destructive)
```

## Rules

- Communicate with the user in Hebrew; code, identifiers and docs in English.
- Work feature by feature; stop after each feature and wait for approval.
- The frontend must never access the database or contain catalog data; never put secrets in
  `VITE_` variables or frontend code.
- Schema changes only through new files in `supabase/migrations/` (never edit an applied migration).
- Keep it simple: no unnecessary dependencies or abstractions.

## Documentation is part of every task

Every area of the system has a document in `docs/`. When a task adds or changes an area, update its
document in the same branch (or add a new one and link it from `docs/README.md`). A task is not
complete while its documentation is out of date.

## Git workflow

@docs/git-workflow.md
