# Testing

Vitest in each app. Run everything with `npm test`, or `npm run check` for the full gate.

## Backend (`apps/backend/test`)

| File                        | What it tests                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.test.ts`              | Token verification (valid, expired, foreign key, wrong issuer/audience/role, anonymous, HS256, unsigned) and `withUser` (role, `auth.uid()`, RLS, reset after errors, rollback)                                                                                                                                                                                                                         |
| `me.api.test.ts`            | `GET`/`PATCH /api/me` over HTTP: 200, 401 cases, 404, validation 400, 413, no caching, only own profile changes                                                                                                                                                                                                                                                                                         |
| `profiles.db.test.ts`       | Profile trigger on sign-up (name fallbacks, truncation, cascade), constraints, RLS (own row only, no insert/delete, anon denied)                                                                                                                                                                                                                                                                        |
| `topics.api.test.ts`        | Topics: the topics of a part of the Shulchan Aruch, the topics Sefaria divides inside a siman joined, none for other books, the topic of every unit of a track                                                                                                                                                                                                                                          |
| `dailyCycles.api.test.ts`   | Daily cycles: the cycle dates of the templates; joining Daf Yomi from the start (the days that passed are behind) and from today (the rest of the cycle, the same daf as everyone), Mishnah Yomit (its book is the tractate) and 929 (Sunday–Thursday) from today; the daily Rambam from today, and its two chapters in one; the next cycle ahead of time; the content is kept; wrong schedules refused |
| `studyLevel.api.test.ts`    | Counting level: a Talmud-like collection counted by daf (default, by amud on request, content without the level refused, progress stored on the daf); the Mishnah by mishnah and by chapter                                                                                                                                                                                                             |
| `tracks.api.test.ts`        | Templates and `/api/tracks` over HTTP: create from template (annual / mid-year custom), from units and ranges, overlap 409, validation 400, own tracks only (404), rename, delete                                                                                                                                                                                                                       |
| `tracks.db.test.ts`         | Templates seed and read-only grants; tracks/track_items RLS (owner only, no writes for others, anon denied), date constraints, cascade                                                                                                                                                                                                                                                                  |
| `schedule.api.test.ts`      | Daily board (Tanakh 5787: 385 days, extra chapters first), day statuses, days behind, marking days (past, today, future) and units and what the marks answer, independent tracks, `/api/today` with a fixed clock                                                                                                                                                                                       |
| `stats.api.test.ts`         | Statistics with a fixed clock: learning days (by marking time), completed / partial / skipped days for all tracks and one track, calendar statuses, validation, empty user                                                                                                                                                                                                                              |
| `search.api.test.ts`        | Catalog search: books with ancestors, no leaves, order, limit, literal wildcards, validation                                                                                                                                                                                                                                                                                                            |
| `scheduleEngine.test.ts`    | Even spread with extra units first (8/3, N = D, N < D, 929/385), full coverage, days behind, study days                                                                                                                                                                                                                                                                                                 |
| `progress.db.test.ts`       | Progress RLS (owner only, anon denied, no updates), cascade with the track                                                                                                                                                                                                                                                                                                                              |
| `hebrewCalendar.test.ts`    | 1 Tishrei and annual ranges (regular and leap years), ISO date arithmetic and validation                                                                                                                                                                                                                                                                                                                |
| `content.api.test.ts`       | Generic catalog API over HTTP: collections, unit with breadcrumbs, children in order, leaf counts, private units hidden (404), invalid ids (400), stats per collection, which answers browsers may keep                                                                                                                                                                                                 |
| `customContent.api.test.ts` | `/api/my-books` over HTTP: create (labels per type, limits), rename, add / remove units, 409 when a track uses them, delete, use in a track (`leafType`), privacy between users, not in the catalog                                                                                                                                                                                                     |
| `contentUnits.db.test.ts`   | Content tree on a synthetic depth-5 Mishnah-like tree: depth/root/sort_path/is_leaf triggers, sibling reorder, subtree delete, constraints, RLS (anon / owner / other user); users write only their own units and only the allowed columns                                                                                                                                                              |
| `tanakh.db.test.ts`         | Tanakh seed: verification checks, the exact list of 39 books and chapter counts, 929 chapters in order (Genesis 1 … Chronicles II 36), Hebrew-numeral labels, Sefaria refs, idempotent reseed                                                                                                                                                                                                           |
| `supabaseEmulation.test.ts` | Local Supabase emulation: `auth.uid()` for a user / anon, role reset                                                                                                                                                                                                                                                                                                                                    |
| `dbSetup.test.ts`           | `db:setup` runner: fresh database, re-run skips, rollback on failed verification                                                                                                                                                                                                                                                                                                                        |
| `health.test.ts`            | Health 200/503, JSON 404/500, no leaked details, CORS                                                                                                                                                                                                                                                                                                                                                   |
| `params.test.ts`            | Positive-integer parameter validation                                                                                                                                                                                                                                                                                                                                                                   |
| `env.test.ts`               | Configuration parsing and rejection of invalid values                                                                                                                                                                                                                                                                                                                                                   |

### In-memory PostgreSQL

`test/helpers/testDb.ts` starts **PGlite** (PostgreSQL compiled to WebAssembly), runs
`supabase/local/emulate_supabase.sql` (Supabase's `anon`/`authenticated` roles, `auth.users`,
`auth.uid()`), and applies the real `supabase/migrations` and `supabase/seeds/`.
`asUser(pg, userId | null, fn)` runs `fn` as `anon` or as a signed-in user, to test RLS.
`test/helpers/server.ts` runs the real app on a random port. `test/helpers/auth.ts` signs
Supabase-like access tokens with a locally generated ES256 key and returns a matching verifier. No Docker or Supabase account needed.

## Frontend (`apps/frontend/src`)

- `lib/api/client.test.ts` — API client with a stubbed `fetch`.
- `lib/dates.test.ts` — Hebrew / Gregorian date formatting.
- `lib/learning.test.ts` — portion titles, even-spread preview, percents.
- `lib/preferences/preferences.test.ts` — reading stored display settings.
- `features/tracks/selection.test.ts` — books and chosen parts ↔ a track's unit ids; the label of the parts' runs (`א׳–ג׳, ט׳`).
- `features/today/todayTracks.test.ts` — what is due today, tracks to catch up.
- `components/States.test.tsx` — connection error vs. server error message.
- `app/AppRoutes.test.tsx` — routes per session state, rendered with `react-dom/server` and a
  `MemoryRouter` (no DOM library needed).

## Not covered automatically

- The `pg` driver's network connection to a real Supabase project (TLS, pooler). Verified manually
  with `npm run db:setup` and the curl commands in [api.md](api.md).
- Interaction in the browser (clicks, sign-in flow): checked manually.

## Writing tests

- Database behavior: use `createTestDatabase()` — test against real SQL, don't mock queries.
- RLS: use `asUser()`; test anon, the owner and another user.
- Signed-in endpoints: `startTestServer({ db, verifyToken })` with `createTestAuth()`; test 401.
- HTTP behavior: use `startTestServer({ db })`.
- Every new endpoint needs success, validation (400) and not-found (404) cases.
