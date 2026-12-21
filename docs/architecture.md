# Architecture

## Overview

```text
Browser ──▶ Frontend (React, Vite) ──/api──▶ Backend (Express) ──SQL──▶ Supabase PostgreSQL
```

| Component | Responsibility                                                         | Never does                                            |
| --------- | ---------------------------------------------------------------------- | ----------------------------------------------------- |
| Frontend  | UI, calls the REST API                                                 | Access the database, hold secrets, store catalog data |
| Backend   | REST API, validation, business logic, database access, errors, logging | Expose database details to clients                    |
| Database  | Source of truth for the catalog and user data                          | Accept writes from public API roles                   |

## Product

**מעקב לימודי** is a multi-user learning tracker: a generic content tree (`content_units`), a list of
tracks per user, per-track progress, Google sign-in and RLS-enforced user data. Details and phases:
[design/generic-learning-tracker.md](design/generic-learning-tracker.md).

## Monorepo layout

```text
apps/frontend/     React app            → docs/frontend.md
apps/backend/      Express API          → docs/backend.md, docs/api.md
packages/shared/   Shared API types     → docs/shared.md
supabase/          Migrations, seed     → docs/database.md
docker/            Docker support files → docs/docker.md
scripts/dev.mjs    Runs both apps in development
docs/              This documentation
```

npm workspaces link the packages; there is one root `package-lock.json`.

## Key decisions

| Decision                                                              | Why                                                                                                              |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Separate frontend and backend apps                                    | Clear security boundary: credentials and SQL live only on the server.                                            |
| Backend uses `pg` (direct PostgreSQL), not `supabase-js`              | The same SQL runs in production and in tests against an in-memory PostgreSQL (PGlite).                           |
| Repositories depend on a tiny `Db` interface                          | Production passes a `pg` pool, tests pass PGlite — no mocks of SQL.                                              |
| Shared package is type-only                                           | No build step; nothing from it runs at runtime.                                                                  |
| Backend runs TypeScript directly in development (Node type stripping) | No `tsx`/`ts-node`; production still compiles to `dist/`.                                                        |
| Vite proxies `/api` in development, nginx in Docker                   | The browser sees one origin there. On Render it calls the backend directly (CORS, see [hosting.md](hosting.md)). |
| Stable `catalog_key` for shared content units                         | Keys (`tanakh.joshua.1`) are the same in every environment; ids may differ between them.                         |
| Minimal dependencies                                                  | Custom CORS/logging/validation are a few lines each; fewer packages to maintain and audit.                       |

## Request flow (example: `GET /api/catalog/units/615`)

1. `routes/index.ts` maps the URL to `catalogController.getUnit`.
2. The controller validates `unitId` (`parsePositiveInt`) → `400` if invalid.
3. `catalogService.getUnit` calls the repository → `404` if missing.
4. `contentRepository.findUnitById` runs one parameterized SQL query.
5. The controller responds `{ "data": ... }`; errors go through `errorHandler` → `{ "error": ... }`.
