# Testing

Vitest in each app. Run everything with `npm test`, or `npm run check` for the full gate.

## Backend (`apps/backend/test`)

| File                      | What it tests                                                                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalog.api.test.ts`     | Real Express app over HTTP → real SQL → PostgreSQL: books order/counts, chapters per book, sequence boundaries (1, 24/25, 742, 743), invalid ids and sequences, stats |
| `catalog.db.test.ts`      | Migration + seed: exact book list, 34/21/13 books, 742 chapters, deterministic IDs, constraints, idempotent seed, RLS and revoked write privileges                    |
| `dbSetup.test.ts`         | `db:setup` runner: fresh database, re-run skips, rollback on failed verification                                                                                      |
| `health.test.ts`          | Health 200/503, JSON 404/500, no leaked details, CORS                                                                                                                 |
| `validateCatalog.test.ts` | Catalog consistency checks                                                                                                                                            |
| `params.test.ts`          | Positive-integer parameter validation                                                                                                                                 |
| `env.test.ts`             | Configuration parsing and rejection of invalid values                                                                                                                 |

### In-memory PostgreSQL

`test/helpers/testDb.ts` starts **PGlite** (PostgreSQL compiled to WebAssembly), creates Supabase's
`anon`/`authenticated` roles, and applies the real `supabase/migrations` and `supabase/seeds/`.
`test/helpers/server.ts` runs the real app on a random port. No Docker or Supabase account needed.

## Frontend (`apps/frontend/src`)

`lib/api/client.test.ts` — API client with a stubbed `fetch`.

## Not covered automatically

- The `pg` driver's network connection to a real Supabase project (TLS, pooler). Verified manually
  with `npm run db:setup` and the curl commands in [api.md](api.md).
- UI rendering (no component tests yet).

## Writing tests

- Database behavior: use `createTestDatabase()` — test against real SQL, don't mock queries.
- HTTP behavior: use `startTestServer({ db })`.
- Every new endpoint needs success, validation (400) and not-found (404) cases.
