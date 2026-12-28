# Backend

Node.js + TypeScript + Express 5, in `apps/backend`. The only component that accesses the database.

## Layers

```text
src/
├── server.ts        Entry: load config, create DB pool, listen, startup catalog check, graceful shutdown
├── app.ts           createApp({ db, corsOrigins, logger, verifyToken, now, sefaria }) — builds the app, no side effects (used by tests)
├── auth/            verifyToken (JWKS), requireAuth middleware, withUser (RLS) — see auth.md
├── routes/          URL → controller (index.ts mounts everything under /api)
├── controllers/     HTTP layer: validate params (params.ts), call services, send { data }
├── services/        Business logic: catalogService, profileService, trackService, scheduleService,
│                    customContentService (private books), statsService, healthService,
│                    textService (reading screen: passages, memory cache, fetching ahead), sefariaClient (the only
│                    code that talks to Sefaria), scheduleEngine (pure: spread units over days,
│                    days behind), hebrewCalendar (1 Tishrei, annual ranges, Israel date, ISO dates)
├── repositories/    All SQL — parameterized queries only: contentRepository (content tree),
│                    customContentRepository, profileRepository, trackRepository, templateRepository, progressRepository,
│                    textRepository (passages and their neighbours)
├── middleware/      cors, requestLogger, notFoundHandler + errorHandler
├── config/          env.ts (validated config), logger.ts, database.ts (pg pool + TLS), textSources.ts
│                    (Sefaria versions of each collection, allowed licenses)
└── types/           db.ts (Db interface), errors.ts (HttpError, badRequest, unauthorized, notFound, conflict, …)
scripts/
├── db-setup.ts      CLI for `npm run db:setup`
├── verify-texts.ts  Development only: checks the text versions against the live Sefaria (not CI)
└── dbSetup.ts       Migration/seed runner (see database.md)
```

Dependency direction: routes → controllers → services → repositories → `Db`. Each layer is created
with a factory function (`createCatalogService(content)`), wired together in `app.ts`.

The backend connects with a privileged database role, so **RLS does not protect its queries** by
itself. Public catalog queries filter by owner explicitly (`owner_id is null`); every query on user
data runs inside `withUser(db, user, tx => …)`, which switches to role `authenticated` with the
user's token claims so RLS applies ([auth.md](auth.md)).

### Adding an endpoint

1. SQL in a repository method.
2. Logic/404s in a service.
3. Param validation + response in a controller.
4. Route in `routes/index.ts`.
5. Types in `packages/shared` if the frontend uses the response.
6. Tests in `apps/backend/test`, docs in [api.md](api.md).

For a signed-in endpoint: add `auth` (requireAuth) in the route, read the user with
`currentUser(res)`, and run its SQL through `withUser`. Add `json` only on routes with a body.

## Configuration

`apps/backend/.env` (git-ignored; see `.env.example`). Validated at startup by `config/env.ts` —
invalid values stop the server with a clear message.

| Variable               | Default                 | Description                                                               |
| ---------------------- | ----------------------- | ------------------------------------------------------------------------- |
| `DATABASE_URL`         | required                | PostgreSQL connection string, **without** `sslmode`                       |
| `DATABASE_SSL`         | `true`                  | TLS to the database (`false` only for local databases)                    |
| `DATABASE_SSL_CA_FILE` | —                       | CA certificate path for full certificate verification                     |
| `PORT`                 | `3001`                  | HTTP port                                                                 |
| `NODE_ENV`             | `development`           | `development` / `production` / `test`                                     |
| `SUPABASE_URL`         | required                | Project URL (`https://<ref>.supabase.co`); verifies access tokens. Public |
| `CORS_ORIGINS`         | `http://localhost:5173` | Comma-separated allowed origins; `*` is rejected                          |
| `LOG_LEVEL`            | `info`                  | `debug` / `info` / `warn` / `error`                                       |
| `SEFARIA_API_KEY`      | —                       | Optional free Sefaria API key, sent with text requests. Never in frontend |

Without `DATABASE_SSL_CA_FILE` the connection is encrypted but the server certificate is not
verified — set it for production.

## Database access

`config/database.ts` creates a `pg` pool (max 10 connections, 5 s connect timeout, 10 s statement
timeout). Idle connections are kept for 10 minutes with TCP keep-alive: opening one costs a TLS
handshake (~160 ms from Frankfurt to the database), so requests after a pause reuse them. A
connection that the database closes while idle is logged and replaced, never crashes the server.
Ten connections are enough for the expected load (a request holds one for ~50–120 ms); more would
count against the Supabase session pooler's limit. Repositories only see the `Db` interface (`query(text, params)` and
`transaction(fn)` — one connection, commit or rollback), so tests can pass PGlite.
SQL aliases columns to camelCase (`name_he as "nameHe"`), so rows need no mapping.

## Errors

- Throw `badRequest(msg)` / `unauthorized()` / `notFound(msg)` (`types/errors.ts`); Express 5
  forwards async errors. Malformed JSON bodies → `400`, oversized → `413`.
- `errorHandler` returns `{ "error": { "code", "message" } }`.
- Any other error → logged with stack, client gets a generic `500 INTERNAL_ERROR` (no SQL or
  connection details leak).

## Logging

`config/logger.ts`: one line per entry, `ISO-time LEVEL message {json-meta}`, filtered by
`LOG_LEVEL`. `requestLogger` logs every request (method, URL, status, duration; 4xx = warn,
5xx = error). On startup the server reads the catalog once and logs
`Catalog OK: tanakh (929 units)`, or a warning when it is empty or unreachable.

## Security

- Only the backend holds database credentials.
- CORS allowlist (`CORS_ORIGINS`); GET/POST/PUT/PATCH/DELETE/OPTIONS; headers `Authorization`, `Content-Type`.
  Preflight is answered before sign-in is checked and kept by browsers for two hours (`Max-Age: 7200`).
  CORS only tells browsers which sites may read the answers: every request is still signed in and
  validated as usual.
- `x-powered-by` disabled, `X-Content-Type-Options: nosniff`.
- Caching: signed-in responses `private, no-store` (`requireAuth`); shared content kept by browsers
  for an hour (`middleware/sharedCache.ts`, see [api.md](api.md)); errors `no-store` (`errorHandler`).
- Route params validated as positive integers ≤ 2147483647 before reaching SQL; all SQL is parameterized.
- Authentication: Supabase access tokens verified against the project's public keys; user data
  accessed only through `withUser` (RLS). JSON bodies limited to 10 KB and parsed after
  authentication. See [auth.md](auth.md).

## Running

| Mode        | Command                                          |
| ----------- | ------------------------------------------------ |
| Development | `npm run dev:backend` (auto-restart on change)   |
| Production  | `npm run build:backend && npm run start:backend` |
| Docker      | see [docker.md](docker.md)                       |
