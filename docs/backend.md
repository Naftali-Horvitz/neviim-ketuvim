# Backend

Node.js + TypeScript + Express 5, in `apps/backend`. The only component that accesses the database.

## Layers

```text
src/
├── server.ts        Entry: load config, create DB pool, listen, startup catalog check, graceful shutdown
├── app.ts           createApp({ db, corsOrigins, logger }) — builds the app, no side effects (used by tests)
├── routes/          URL → controller (index.ts mounts everything under /api)
├── controllers/     HTTP layer: validate params (params.ts), call services, send { data }
├── services/        Business logic: catalogService, healthService, validateCatalog
├── repositories/    All SQL — parameterized queries only: contentRepository (content tree),
│                    catalogRepository (legacy books/chapters)
├── middleware/      cors, requestLogger, notFoundHandler + errorHandler
├── config/          env.ts (validated config), logger.ts, database.ts (pg pool + TLS)
└── types/           db.ts (Db interface), errors.ts (HttpError, badRequest, notFound)
scripts/
├── db-setup.ts      CLI for `npm run db:setup`
└── dbSetup.ts       Migration/seed runner (see database.md)
```

Dependency direction: routes → controllers → services → repositories → `Db`. Each layer is created
with a factory function (`createCatalogService(repo, content)`), wired together in `app.ts`.

The backend connects with a privileged database role, so **RLS does not protect its queries**:
every query on `content_units` must filter by owner itself (the public catalog: `owner_id is null`).

### Adding an endpoint

1. SQL in a repository method.
2. Logic/404s in a service.
3. Param validation + response in a controller.
4. Route in `routes/index.ts`.
5. Types in `packages/shared` if the frontend uses the response.
6. Tests in `apps/backend/test`, docs in [api.md](api.md).

## Configuration

`apps/backend/.env` (git-ignored; see `.env.example`). Validated at startup by `config/env.ts` —
invalid values stop the server with a clear message.

| Variable               | Default                 | Description                                            |
| ---------------------- | ----------------------- | ------------------------------------------------------ |
| `DATABASE_URL`         | required                | PostgreSQL connection string, **without** `sslmode`    |
| `DATABASE_SSL`         | `true`                  | TLS to the database (`false` only for local databases) |
| `DATABASE_SSL_CA_FILE` | —                       | CA certificate path for full certificate verification  |
| `PORT`                 | `3001`                  | HTTP port                                              |
| `NODE_ENV`             | `development`           | `development` / `production` / `test`                  |
| `CORS_ORIGINS`         | `http://localhost:5173` | Comma-separated allowed origins; `*` is rejected       |
| `LOG_LEVEL`            | `info`                  | `debug` / `info` / `warn` / `error`                    |

Without `DATABASE_SSL_CA_FILE` the connection is encrypted but the server certificate is not
verified — set it for production.

## Database access

`config/database.ts` creates a `pg` pool (max 10 connections, 5 s connect timeout, 10 s statement
timeout). Repositories only see the `Db` interface (`query(text, params)`), so tests can pass PGlite.
SQL aliases columns to camelCase (`name_he as "nameHe"`), so rows need no mapping.

## Errors

- Throw `badRequest(msg)` / `notFound(msg)` (`types/errors.ts`); Express 5 forwards async errors.
- `errorHandler` returns `{ "error": { "code", "message" } }`.
- Any other error → logged with stack, client gets a generic `500 INTERNAL_ERROR` (no SQL or
  connection details leak).

## Logging

`config/logger.ts`: one line per entry, `ISO-time LEVEL message {json-meta}`, filtered by
`LOG_LEVEL`. `requestLogger` logs every request (method, URL, status, duration; 4xx = warn,
5xx = error). On startup the server validates the catalog (`validateCatalog`) and logs
`Catalog OK: 34 books, 742 chapters` or the problems found.

## Security

- Only the backend holds database credentials.
- CORS allowlist (`CORS_ORIGINS`), GET/OPTIONS only.
- `x-powered-by` disabled, `X-Content-Type-Options: nosniff`.
- Route params validated as positive integers ≤ 2147483647 before reaching SQL; all SQL is parameterized.
- Authentication: not implemented yet (planned for a future feature).

## Running

| Mode        | Command                                          |
| ----------- | ------------------------------------------------ |
| Development | `npm run dev:backend` (auto-restart on change)   |
| Production  | `npm run build:backend && npm run start:backend` |
| Docker      | see [docker.md](docker.md)                       |
