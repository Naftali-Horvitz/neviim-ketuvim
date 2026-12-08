# Design: Generic Learning Tracker

| Status   | Approved — implementation in phases (see [Implementation plan](#8-implementation-plan)) |
| -------- | --------------------------------------------------------------------------------------- |
| Product  | **מעקב לימודי** (Learning Tracker)                                                      |
| Replaces | The Nevi'im/Ketuvim-only tracker (F1–F2)                                                |

The product changes from a dedicated Tanakh tracker into a generic, multi-user learning tracker.
Each user manages multiple independent trackers. A tracker contains one or more **tracks** that are
learned in parallel, each with its own content and its own daily study schedule. Content comes from
a shared catalog of sacred texts (and later from the user's own content). The existing
Nevi'im/Ketuvim catalog becomes the first catalog collection and template — it is no longer the
whole application.

The architecture stays as agreed: React + Vite frontend → Express backend → Supabase PostgreSQL,
with Supabase Auth. The frontend never talks to PostgreSQL.

## Decisions log

| #   | Decision                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Sign-in with **Google only** (Supabase Auth, Google provider).                                                                                          |
| D2  | Repeated learning ("rounds") is **not** implemented now, but the schema supports it (`progress.round`).                                                 |
| D3  | The catalog includes the **Torah** as well: Tanakh = 39 books, 929 chapters.                                                                            |
| D4  | npm packages renamed from `@neviim-ketuvim/*` to `@learning-tracker/*`. The GitHub repository name is unchanged.                                        |
| D5  | Daily study schedules are **in scope now** (replaces the earlier "schedule deferred").                                                                  |
| D6  | One generic content tree (`content_units`) instead of book/chapter tables.                                                                              |
| D7  | User data is accessed by the backend **through RLS** (`set local role authenticated` + JWT claims), not by bypassing it.                                |
| D8  | A tracker contains **tracks**. Tracks run in parallel ("every day a little of each"); content inside a track is learned in sequence.                    |
| D9  | Fixed annual plans run from **1 Tishrei** of a Hebrew year until the next 1 Tishrei (last study day: 29 Elul).                                          |
| D10 | Learning happens **every day**, including Shabbat and holidays.                                                                                         |
| D11 | Units are spread **exactly evenly** over the days: each day gets ⌊N/D⌋ or ⌈N/D⌉ units, and the track ends exactly on its last day.                      |
| D12 | The schedule is **fixed**: it never re-plans. The app shows how many days the user is behind. Any day (past, today or future) can be marked as learned. |
| D13 | A user can choose the **duration of each track** (week, month, 3 months, year, or an end date) — in the first version, in a simple form.                |
| D14 | Fixed global cycles such as **Daf Yomi** come later (Babylonian Talmud catalog + cycle anchor). The schema supports them from the start.                |
| D15 | Every catalog unit can carry a **`sefaria_ref`**, preparing a future integration that shows the text from Sefaria inside the app.                       |
| D16 | Hebrew dates are computed with the built-in `Intl` Hebrew calendar (no extra dependency). Days are civil dates in the `Asia/Jerusalem` time zone.       |

## 1. Product requirements

**Users**

- Sign in with Google (Supabase Auth). Each user has a basic profile (display name).

**Shared catalog**

- A large and growing library of sacred texts, stored as a tree of any depth, for example:
  - Tanakh → Section → Book → Chapter
  - Mishnah → Order → Tractate → Chapter → Mishnah
  - Babylonian Talmud → Tractate → Daf
  - Shulchan Aruch → Part → Siman → Se'if
- Publicly readable. Changed only by migrations/seeds — never by users.
- First version: Tanakh (Torah, Nevi'im, Ketuvim). Further collections are added as data.

**Trackers and tracks**

- A user has any number of trackers (title, description).
- A tracker contains ordered **tracks**. Example — Yossi's tracker:

  | Track                     | Structure                    | Marked unit |
  | ------------------------- | ---------------------------- | ----------- |
  | Talmud, tractate Berakhot | Tractate → Daf               | daf         |
  | Mishnah, tractate Shabbat | Tractate → Chapter → Mishnah | mishnah     |
  | Complete Tanakh           | Section → Book → Chapter     | chapter     |
  | Shulchan Aruch, siman 343 | Siman → Se'if                | se'if       |

- A track has a title, its content (an ordered list of catalog units of any level — a collection,
  a section, a book, a single siman…) and a schedule.
- Tracks run in parallel; content inside a track is learned in order.
- A unit may not appear twice in the same tracker, including through an ancestor or descendant
  (no overlap).

**Templates**

- A template is a predefined track: content plus a schedule rule. Examples:
  - **נביאים וכתובים בשנה** — Nevi'im + Ketuvim (34 books, 742 chapters), annual plan.
  - **תנ״ך בשנה** — complete Tanakh (39 books, 929 chapters), annual plan.
- A track can be created from a template, any number of times.

**Schedules**

- Each track has one schedule type:
  - **Annual** (D9): 1 Tishrei of a chosen Hebrew year → 29 Elul of that year.
  - **Custom** (D13): from a start date for a chosen duration (week, month, 3 months, year) or until
    a chosen end date. Example: "Mishnah Seder Moed within a month", "Tanakh in three months".
  - **Fixed cycle** (D14, later): anchored to a global cycle such as Daf Yomi.
  - **None**: content only, no dates.
- The units of the track are spread exactly evenly over all days (D10, D11).
- The schedule is fixed (D12). The track shows "behind by X days" = the number of past days whose
  portion is not fully learned.
- Marking a day as learned marks all units of that day. Any day can be marked or unmarked: past days,
  today (even if yesterday was not learned) and future days.

**Track view** (as in the POC)

- Title, Hebrew date range, progress bar ("learned 6 of 742 chapters · 0.8%").
- Tab **units table**: section, book, unit, sequence number in the track, learned checkbox; filter by
  section/book; "remaining only"; learned rows struck through.
- Tab **daily board**: summary line ("386 days · ~2 chapters a day · ends 29 Elul"), then one row per
  day: Hebrew date, civil date, amount, from, to, learned checkbox.

**Dashboard**

- All trackers with their tracks, progress and "behind by X days".
- **Today:** the portion of every track for today.

**Custom content** (later phase)

- Users create their own books/structures (private), including "new book with N chapters".

**Privacy**

- Trackers, tracks, progress and custom content are private to their owner.

**Later (not in the first version)**

- Daf Yomi and other fixed cycles; Babylonian Talmud, Mishnah, Shulchan Aruch and more collections.
- Reading the text from Sefaria inside the app.
- Alerts about missed days; "only unlearned days" view on the dashboard; statistics.
- Rounds (D2). Weighting the daily portion by text length instead of unit count.
- Sharing between users; user-published templates.

## 2. Database schema

```text
unit_types ◄── content_units (tree) ◄──┬── track_template_items ──► track_templates
                                        │
auth.users ──► profiles                 ├── tracker_items ──► tracker_tracks ──► trackers ◄── auth.users
                                        └── progress ─────────────────────────► trackers
```

```sql
-- Unit types (lookup): collection, section, book, order, tractate, chapter,
-- mishnah, daf, siman, seif, custom  ("chelek" is covered by section — decided in G1)
create table public.unit_types (
  code    text primary key,
  name_he text not null
);

-- One tree for all content: shared catalog (owner_id is null) and private custom content.
create table public.content_units (
  id          bigint generated always as identity primary key,
  catalog_key text unique,            -- stable key for shared units, e.g. 'tanakh.joshua.1'; null for custom content
  owner_id    uuid references auth.users (id) on delete cascade,   -- null = shared catalog
  parent_id   bigint references public.content_units (id) on delete cascade,
  root_id     bigint not null,        -- top collection of the tree (set by trigger)
  unit_type   text not null references public.unit_types (code),
  title_he    text not null check (length(btrim(title_he)) between 1 and 200),
  label_he    text,                   -- short label within the parent: 'א', 'ב.', 'סעיף ג'
  number      integer,                -- numeric value where meaningful (chapter 1, daf 2, siman 343)
  position    integer not null check (position > 0),     -- order among siblings
  depth       smallint not null,
  sort_path   integer[] not null,     -- positions from root to this unit; ORDER BY sort_path = full tree order
  is_leaf     boolean not null default true,             -- maintained by trigger
  sefaria_ref text,                   -- D15: e.g. 'Joshua 1', 'Berakhot 2a'; null when unknown
  created_at  timestamptz not null default now(),
  check ((owner_id is null) = (catalog_key is not null)),
  unique (parent_id, position) deferrable initially deferred
);
-- Indexes: parent_id, owner_id, (root_id, sort_path).
-- Trigger: a child must have the same owner as its parent; sets root_id, depth, sort_path, is_leaf.

-- A template is a predefined track: content + schedule rule.
create table public.track_templates (
  id             bigint generated always as identity primary key,
  catalog_key    text not null unique,      -- 'tanakh.neviim-ketuvim.annual'
  title_he       text not null,
  description_he text,
  schedule_kind  text not null check (schedule_kind in ('none', 'annual', 'custom', 'fixed_cycle')),
  cycle_start    date,                      -- fixed_cycle only (e.g. Daf Yomi cycle start)
  check ((schedule_kind = 'fixed_cycle') = (cycle_start is not null))
);

create table public.track_template_items (
  template_id bigint references public.track_templates (id) on delete cascade,
  unit_id     bigint not null references public.content_units (id),
  position    integer not null,
  primary key (template_id, position)
);

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at   timestamptz not null default now()
);  -- created by a trigger on auth.users insert

create table public.trackers (
  id          uuid primary key default gen_random_uuid(),   -- appears in URLs: not sequential
  owner_id    uuid not null references auth.users (id) on delete cascade,
  title       text not null check (length(btrim(title)) between 1 and 120),
  description text check (length(description) <= 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, owner_id)                  -- target of the composite foreign keys below
);

-- Tracks run in parallel inside a tracker; each has its own schedule.
create table public.tracker_tracks (
  id            uuid primary key default gen_random_uuid(),
  tracker_id    uuid not null,
  owner_id      uuid not null,
  title         text not null check (length(btrim(title)) between 1 and 120),
  position      integer not null,
  template_id   bigint references public.track_templates (id) on delete set null,
  schedule_kind text not null check (schedule_kind in ('none', 'annual', 'custom', 'fixed_cycle')),
  start_date    date,                    -- first study day (inclusive)
  end_date      date,                    -- last study day (inclusive)
  created_at    timestamptz not null default now(),
  foreign key (tracker_id, owner_id) references public.trackers (id, owner_id) on delete cascade,
  unique (id, owner_id),
  unique (tracker_id, position) deferrable initially deferred,
  check ((schedule_kind = 'none') = (start_date is null and end_date is null)),
  check (end_date >= start_date)
);

create table public.tracker_items (
  id         bigint generated always as identity primary key,
  track_id   uuid not null,
  tracker_id uuid not null,              -- denormalized: enforces "no unit twice per tracker"
  owner_id   uuid not null,
  unit_id    bigint not null references public.content_units (id) on delete cascade,
  position   integer not null,
  foreign key (track_id, owner_id) references public.tracker_tracks (id, owner_id) on delete cascade,
  unique (tracker_id, unit_id),
  unique (track_id, position) deferrable initially deferred
);

create table public.progress (
  tracker_id   uuid not null,
  owner_id     uuid not null,
  unit_id      bigint not null references public.content_units (id) on delete cascade,
  round        smallint not null default 1 check (round > 0),   -- D2: always 1 for now
  completed_at timestamptz not null default now(),
  primary key (tracker_id, unit_id, round),
  foreign key (tracker_id, owner_id) references public.trackers (id, owner_id) on delete cascade
);
-- Indexes on every foreign key column.
```

Key points:

- **Generic tree** (`parent_id` + `unit_type`): no assumption that a book consists of chapters; a
  single siman is a unit like a whole book.
- **`sort_path`** gives the full tree order without recursive queries. A unit's sequence number in a
  track = item order, then `sort_path` of the leaves below the item.
- **Tracks** carry the schedule; items belong to a track. A template creates one track.
- **Progress is per tracker and unit**, not per day: a "day" is a view over its units, so marking a
  day and marking its units are the same data.
- **`owner_id` is denormalized** for simple, indexed RLS; composite foreign keys guarantee it matches.
- **`catalog_key`** keeps seeds idempotent and stable across environments.
- Room for the future: `progress.round` (D2), `schedule_kind = 'fixed_cycle'` + `cycle_start` (D14),
  `sefaria_ref` (D15).

## 3. Schedule engine

Pure TypeScript functions in the backend, no stored daily rows. Inputs: the ordered leaf units of a
track, `start_date`, `end_date`, the user's completed units.

- **Days:** `D = end_date − start_date + 1` (every day counts, D10).
- **Even spread (D11):** with `N` units, day `i` (0-based) gets units
  `[⌊i·N/D⌋, ⌊(i+1)·N/D⌋)`. Every day gets ⌊N/D⌋ or ⌈N/D⌉ units; the last unit falls on the last day.
  If `N < D`, some days have no units (shown as "no study").
- **Annual dates (D9):** 1 Tishrei of year Y is found by scanning the possible Gregorian range with
  `Intl.DateTimeFormat('he-u-ca-hebrew')`; the end is the day before 1 Tishrei of Y+1. A Hebrew year
  has 353–385 days, so the daily amount differs between years.
- **Custom dates (D13):** start date + preset duration (7 days, 1 month, 3 months, 1 year) or an
  explicit end date.
- **Behind (D12):** number of days before today whose units are not all completed. "Today" is the
  civil date in `Asia/Jerusalem` (D16).
- **Fixed cycle (D14, later):** day index = date − `cycle_start`; one unit per day.

The engine is unit-tested independently of the database (leap years, `N < D`, `N = D`, `N > D`,
boundaries).

## 4. Row Level Security

| Table                                                   | `anon`                        | `authenticated`                                                                     |
| ------------------------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------- |
| `unit_types`, `track_templates`, `track_template_items` | read                          | read                                                                                |
| `content_units`                                         | read where `owner_id is null` | read shared + own; insert/update/delete only where `owner_id = (select auth.uid())` |
| `trackers`, `tracker_tracks`                            | none                          | all operations only where `owner_id = (select auth.uid())`                          |
| `tracker_items`, `progress`                             | none                          | owner only; `with check` also requires the unit to be visible (shared or own)       |
| `profiles`                                              | none                          | read/update own row                                                                 |

- Use `(select auth.uid())`, not `auth.uid()`, so it is evaluated once per query.
- Write privileges are explicitly revoked from `anon` on every table.

**Backend and RLS (D7).** The backend connects as a privileged role, which bypasses RLS. Every query
on user data therefore runs in a transaction that starts with `set local role authenticated` and
`set_config('request.jwt.claims', …, true)` — the same mechanism Supabase uses. Authorization is
enforced twice: in the services and by RLS in the database. Tests emulate `auth.uid()` and
`auth.users` in PGlite.

## 5. API design

All endpoints under `/api`, same envelope (`{ data }` / `{ error }`). Authenticated endpoints
require `Authorization: Bearer <Supabase access token>`; the backend verifies the JWT. Dates are
ISO `YYYY-MM-DD`; responses include the Hebrew date string where useful.

**Public**

| Endpoint                              | Returns                                 |
| ------------------------------------- | --------------------------------------- |
| `GET /api/health`                     | Backend + database status (exists)      |
| `GET /api/catalog/collections`        | Top-level shared collections            |
| `GET /api/catalog/units/:id`          | A unit with its ancestors (breadcrumbs) |
| `GET /api/catalog/units/:id/children` | Child units                             |
| `GET /api/catalog/templates`, `/:id`  | Track templates (content + schedule)    |
| `GET /api/catalog/stats`              | Catalog statistics (generalized)        |

**Authenticated**

| Endpoint                                               | Purpose                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `GET /api/me`, `PATCH /api/me`                         | Profile                                                                              |
| `GET /api/today`                                       | Today's portion of every track of every tracker                                      |
| `GET /api/trackers`                                    | Trackers with tracks, progress and days behind                                       |
| `POST /api/trackers`                                   | `{ title, description? }`                                                            |
| `GET` / `PATCH` / `DELETE /api/trackers/:id`           | One tracker                                                                          |
| `POST /api/trackers/:id/tracks`                        | `{ templateId, hebrewYear? }` or `{ title, unitIds, schedule }`; `409` on overlap    |
| `PATCH` / `DELETE /api/trackers/:id/tracks/:trackId`   | Rename, change schedule, delete                                                      |
| `PUT /api/trackers/:id/tracks/order`                   | `{ trackIds: [...] }`                                                                |
| `POST /api/trackers/:id/tracks/:trackId/items`         | `{ unitId }`; `409` on overlap                                                       |
| `DELETE …/tracks/:trackId/items/:itemId`               | Remove content                                                                       |
| `PUT …/tracks/:trackId/items/order`                    | `{ itemIds: [...] }`                                                                 |
| `GET …/tracks/:trackId/units?parentId=&remaining=`     | Units table: leaves with sequence number and completion; filter and "remaining only" |
| `GET …/tracks/:trackId/schedule?from=&to=`             | Daily board: date, Hebrew date, amount, from, to, completed; summary; days behind    |
| `PUT` / `DELETE …/tracks/:trackId/schedule/days/:date` | Mark / unmark a whole day                                                            |
| `PUT` / `DELETE /api/trackers/:id/progress/:unitId`    | Mark / unmark one unit                                                               |
| `POST /api/trackers/:id/progress/bulk`                 | `{ unitId, completed }` — all leaves below a unit                                    |
| `POST /api/units`, `PATCH` / `DELETE /api/units/:id`   | Custom content (later phase)                                                         |

Status codes: `400` invalid input, `401` missing/invalid token, `404` not found **or not owned**
(indistinguishable, so other users' resources are not revealed), `409` overlap.

## 6. Frontend features

| Feature            | Content                                                                                                                                                           |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication     | "Sign in with Google", sign-out. `supabase-js` is used **only** for auth (publishable key); the access token is sent to the backend. All data comes from the API. |
| Routing            | `react-router` (new dependency); protected routes                                                                                                                 |
| Dashboard          | Trackers with tracks, progress bars, days behind; **Today** list across all tracks                                                                                |
| Create tracker     | Title and description                                                                                                                                             |
| Add track          | From a template (choose Hebrew year), or choose content from the catalog + duration (week / month / 3 months / year / end date)                                   |
| Track view         | As in the POC: header with Hebrew date range, progress bar, tabs **units table** (filter, remaining only) and **daily board** (mark days)                         |
| Edit track content | Catalog browser to add items; remove; reorder (buttons first, drag later)                                                                                         |
| Custom content     | (later phase) "New book with N chapters", simple tree editor                                                                                                      |
| API client         | Adds the token to every request; handles `401`                                                                                                                    |

The ESLint rule that blocks `@supabase/*` in the frontend will be narrowed to allow
`@supabase/supabase-js` only in `src/lib/auth/`.

## 7. Migration strategy

The Tanakh catalog becomes the first collection of the shared catalog:

```text
תנ״ך (collection, key: tanakh)
├── תורה   (section, tanakh.torah,   position 1) ── 5 books  ── 187 chapters
├── נביאים (section, tanakh.neviim,  position 2) ── 21 books ── 380 chapters
└── כתובים (section, tanakh.ketuvim, position 3) ── 13 books ── 362 chapters
                                                    39 books    929 chapters
```

- Stable keys: book `tanakh.<slug>` (existing slugs kept), chapter `tanakh.<slug>.<n>`;
  `sefaria_ref` like `Joshua 1`.
- Templates (annual schedule):
  - **נביאים וכתובים בשנה** (`tanakh.neviim-ketuvim.annual`): the Nevi'im and Ketuvim sections —
    34 books, 742 chapters (the original product).
  - **תנ״ך בשנה** (`tanakh.full.annual`): the Tanakh collection — 39 books, 929 chapters.
- "תשפ״ז" is no longer in code: it is the Hebrew year the user picks when adding the template.
- The code does not know about Tanakh. Tests also use a synthetic Mishnah-like tree (depth 5) to
  prove the model is generic.

Steps (there is no user data yet, so the migration is simple):

1. A **new** migration creates the new tables and RLS (the applied migration is never edited).
   `books` / `chapters` stay for now.
2. Seeds split into files: `supabase/seeds/01_unit_types.sql`, `10_tanakh.sql`,
   `50_templates.sql`; `db:setup` runs them in order.
3. A new `verify_content_units.sql` checks counts on the new model plus tree integrity
   (`verify_catalog.sql` stays for the legacy tables until G10).
4. Existing endpoints keep working during the transition.
5. A final cleanup migration drops `books` / `chapters` and the old endpoints — only after approval.

Every migration is applied to Supabase only via `npm run db:setup` and only after approval. Nothing
destructive happens before the cleanup phase.

## 8. Implementation plan

Each phase is one branch with tests and documentation, and stops for approval.

| #     | Branch                          | Scope                                                                                                      | Verification                                         |
| ----- | ------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| G0    | `docs/generic-tracker-design`   | Design; rename to "מעקב לימודי"; package rename (done)                                                     | `npm run check`                                      |
| G1    | `feature/content-units-schema`  | `unit_types`, `content_units` (+ `sefaria_ref`), triggers, RLS, Tanakh seed (incl. Torah), tree validation | PGlite: counts, tree integrity, RLS, depth-5 fixture |
| G2    | `feature/catalog-api`           | Generic catalog endpoints + generalized stats; shared types                                                | API tests                                            |
| G3    | `feature/auth`                  | Google sign-in, `profiles` + trigger, backend JWT verification, `withUser` (RLS), `/api/me`                | Test keys; 401/200; RLS as `authenticated`           |
| G4    | `feature/trackers`              | `trackers`, `tracker_tracks`, `tracker_items`, templates, CRUD API                                         | Two-user isolation; overlap → 409                    |
| G5    | `feature/tracker-progress`      | Progress: mark unit, bulk, units table, percentages                                                        | Trackers independent; percentages                    |
| G6    | `feature/schedule-engine`       | Schedule engine (annual + custom), daily board API, mark day, days behind, `/api/today`                    | Engine unit tests (leap years, N vs D); API tests    |
| G7    | `feature/trackers-ui`           | Dashboard + Today, create tracker, add track, track view (units table + daily board, as in the POC)        | Client tests + manual flow                           |
| G8    | `feature/track-content-editing` | Add/remove/reorder content of a track (UI + API)                                                           | Order persisted                                      |
| G9    | `feature/custom-content`        | Custom content (API + UI)                                                                                  | Privacy; no cross-user changes                       |
| G10   | `chore/remove-legacy-catalog`   | Drop `books` / `chapters` and old endpoints                                                                | `npm run check`                                      |
| Later | —                               | Babylonian Talmud + Daf Yomi (fixed cycle), Mishnah, Shulchan Aruch, Sefaria text, alerts, rounds          | Data verified against authoritative sources          |
