# Documentation

One document per area of the system. Keep each document up to date in the same branch as the code
change that affects it (see [git-workflow.md](git-workflow.md)).

| Document                                     | Covers                                                                                |
| -------------------------------------------- | ------------------------------------------------------------------------------------- |
| [architecture.md](architecture.md)           | System overview, monorepo layout, key decisions                                       |
| [development.md](development.md)             | Local setup, scripts, environment variables                                           |
| [frontend.md](frontend.md)                   | React app: structure, API client, styling, configuration                              |
| [backend.md](backend.md)                     | Express app: layers, config, logging, errors, security                                |
| [api.md](api.md)                             | REST API reference                                                                    |
| [database.md](database.md)                   | Content tree, tracks and progress, seeds, RLS, migrations, `db:setup`, Supabase setup |
| [auth.md](auth.md)                           | Google sign-in, token verification, `withUser` (RLS), setup steps                     |
| [shared.md](shared.md)                       | `packages/shared` — API contract types                                                |
| [testing.md](testing.md)                     | Test strategy, what is and isn't covered                                              |
| [docker.md](docker.md)                       | Running the stack with Docker Compose                                                 |
| [hosting.md](hosting.md)                     | Public deployment on Render: setup, checks, prices                                    |
| [performance-audit.md](performance-audit.md) | Performance audit, phase 1 (Hebrew): problems and live measurements, no fixes         |
| [work-plan.md](work-plan.md)                 | Work plan: user experience tasks from using the live app, and the backlog             |
| [git-workflow.md](git-workflow.md)           | Branches, commits, safety rules                                                       |

## Design documents

| Document                                                                     | Status   |
| ---------------------------------------------------------------------------- | -------- |
| [design/generic-learning-tracker.md](design/generic-learning-tracker.md)     | Approved |
| [design/daily-learning-and-reading.md](design/daily-learning-and-reading.md) | Approved |
| [design/reading-screen.md](design/reading-screen.md)                         | Proposed |
| [design/ai-quiz-and-summary.md](design/ai-quiz-and-summary.md)               | Proposed |

## Feature log

| Feature | Summary                                                                                                                                                                                                                                                                      |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | Project foundation: React/Vite app, design tokens, RTL, initial screen                                                                                                                                                                                                       |
| F2      | Full-stack monorepo, Express backend, catalog database (34 books, 742 chapters)                                                                                                                                                                                              |
| G0      | Direction change to a generic learning tracker: design, product renamed to מעקב לימודי, packages renamed to `@learning-tracker/*`                                                                                                                                            |
| G1      | Generic content tree (`unit_types`, `content_units`) with tree triggers and RLS; full Tanakh seeded (39 books, 929 chapters); local Supabase emulation for RLS tests                                                                                                         |
| G2      | Generic catalog API: collections, unit with breadcrumbs, children; per-collection stats; shared content types                                                                                                                                                                |
| G3      | Sign-in with Google (Supabase Auth): `profiles` + sign-up trigger, backend token verification (JWKS), `withUser` (RLS), `GET`/`PATCH /api/me`, sign-in in the frontend                                                                                                       |
| G4      | Tracks and templates: `tracks`, `track_items`, `track_templates` (Tanakh in a year, Nevi'im and Ketuvim in a year), `GET /api/catalog/templates`, `/api/tracks` CRUD                                                                                                         |
| G5      | Progress per track (`progress`), schedule engine (even spread, extra units first), daily board, mark a day or a unit, days behind, `GET /api/today`                                                                                                                          |
| G6      | Statistics (`GET /api/stats`: learning days, completed / partial / skipped days, calendar, per track) and catalog search (`GET /api/catalog/search`)                                                                                                                         |
| G7      | UI foundation: new design tokens (light + dark), Heebo, routing (react-router), app shell (5 tabs / side menu), landing page and sign-in sheet, shared components and states, `useApiData`, full API client                                                                  |
| G8      | All screens: home, today (mark + "well done"), catalog with search and book pages, new track (template with the mid-year choice, or self-build with ranges and pace), track board and menu, statistics, settings; API to edit content, start over and show a unit's progress |
| G8.1    | "Learned up to here": mark everything from the start of a track through a chosen day (`PUT /api/tracks/:id/days/:date/through`)                                                                                                                                              |
| G9      | Private books ("a new book with N chapters"): `/api/my-books`, "הספרים שלי" in the catalog, search and content picker; unit types in the API (`leafType`), so texts say פרקים / דפים / סימנים / עמודים / שיעורים                                                             |
| G9.1    | Study days: a custom schedule can skip days of the week (e.g. Friday and Shabbat); the preview shows the end date                                                                                                                                                            |
| G10     | Removed the former Nevi'im/Ketuvim catalog: `books` / `chapters` tables, `/api/books`, `/api/chapters` and the legacy totals in `/api/catalog/stats`                                                                                                                         |
| H1      | Public deployment prepared: Render Blueprint (`render.yaml`), security headers, installable app (manifest, icons), new favicon                                                                                                                                               |

## Adding a new area

1. Create `docs/<area>.md` with: purpose, where the code lives, how it works, configuration,
   how it is tested, known limitations.
2. Add it to the table above.
