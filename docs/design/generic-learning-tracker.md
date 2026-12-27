# Design: Generic Learning Tracker

| Status   | Approved — implementation in phases (see [Implementation plan](#8-implementation-plan)) |
| -------- | --------------------------------------------------------------------------------------- |
| Product  | **מעקב לימודי** (Learning Tracker)                                                      |
| Replaces | The Nevi'im/Ketuvim-only tracker (F1–F2)                                                |

The product changes from a dedicated Tanakh tracker into a generic, multi-user learning tracker.
Each user has a list of independent **tracks** that are learned in parallel, each with its own
content and its own daily study schedule. Content comes from
a shared catalog of sacred texts (and later from the user's own content). The existing
Nevi'im/Ketuvim catalog becomes the first catalog collection and template — it is no longer the
whole application.

The architecture stays as agreed: React + Vite frontend → Express backend → Supabase PostgreSQL,
with Supabase Auth. The frontend never talks to PostgreSQL.

## Decisions log

| #   | Decision                                                                                                                                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Sign-in with **Google only** (Supabase Auth, Google provider).                                                                                                                                                              |
| D2  | Repeated learning ("rounds") is **not** implemented now, but the schema supports it (`progress.round`).                                                                                                                     |
| D3  | The catalog includes the **Torah** as well: Tanakh = 39 books, 929 chapters.                                                                                                                                                |
| D4  | npm packages renamed from `@neviim-ketuvim/*` to `@learning-tracker/*`. The GitHub repository name is unchanged.                                                                                                            |
| D5  | Daily study schedules are **in scope now** (replaces the earlier "schedule deferred").                                                                                                                                      |
| D6  | One generic content tree (`content_units`) instead of book/chapter tables.                                                                                                                                                  |
| D7  | User data is accessed by the backend **through RLS** (`set local role authenticated` + JWT claims), not by bypassing it.                                                                                                    |
| D8  | ~~A tracker contains tracks.~~ Revised in G4: a user has **one list of tracks** (no tracker container). Tracks run in parallel; content inside a track is learned in sequence.                                              |
| D9  | Fixed annual plans run from **1 Tishrei** of a Hebrew year until the next 1 Tishrei (last study day: 29 Elul).                                                                                                              |
| D10 | Learning happens **every day**, including Shabbat and holidays, unless the user chooses other study days (D22).                                                                                                             |
| D11 | Units are spread **evenly** over the days: each day gets ⌊N/D⌋ or ⌈N/D⌉ units; the **first** N mod D days get the extra unit (8 units in 3 days: 3, 3, 2). The track ends exactly on its last day.                          |
| D12 | The schedule is **fixed**: it never re-plans. The app shows how many days the user is behind. Any day (past, today or future) can be marked as learned.                                                                     |
| D13 | A user can choose the **duration of each track** (week, month, 3 months, year, or an end date) — in the first version, in a simple form.                                                                                    |
| D14 | Fixed global cycles such as **Daf Yomi** come later (Babylonian Talmud catalog + cycle anchor). The schema supports them from the start.                                                                                    |
| D15 | Every catalog unit can carry a **`sefaria_ref`**, preparing a future integration that shows the text from Sefaria inside the app.                                                                                           |
| D16 | Hebrew dates are computed with the built-in `Intl` Hebrew calendar (no extra dependency). Days are civil dates in the `Asia/Jerusalem` time zone.                                                                           |
| D17 | **Progress is per track.** Two tracks may contain the same unit (e.g. "Tanakh in a year" and "Psalms in 60 days"); marking one does not mark the other. A unit may appear only once in a track (no overlap inside a track). |
| D18 | Joining an annual template mid-year: the user **chooses** between the fixed plan (from 1 Tishrei; past days appear as days to catch up) and spreading everything from today until 29 Elul (a custom schedule).              |
| D19 | A track can contain whole units of any level or a **range** (e.g. Psalms 1–70), stored as one item per unit of the range.                                                                                                   |
| D20 | The catalog shows only content that exists (no "coming soon" entries).                                                                                                                                                      |
| D21 | Daily reminder: in the browser (later), possibly WhatsApp after that. No study-time estimates and no streaks for now.                                                                                                       |
| D22 | In a **custom** schedule the user chooses the days of the week (e.g. without Friday and Shabbat). Units are spread only over those days; "30 days" means 30 study days. Annual plans stay fixed, every day.                 |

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

**Tracks**

- A user has any number of tracks, shown as one list. Example:

  | Track                     | Structure                    | Marked unit |
  | ------------------------- | ---------------------------- | ----------- |
  | Talmud, tractate Berakhot | Tractate → Daf               | daf         |
  | Mishnah, tractate Shabbat | Tractate → Chapter → Mishnah | mishnah     |
  | Complete Tanakh           | Section → Book → Chapter     | chapter     |
  | Psalms 1–70               | Chapter range                | chapter     |

- A track has a title, its content (an ordered list of catalog units of any level — a collection,
  a section, a book, a single siman, or a range of units) and a schedule.
- Tracks run in parallel; content inside a track is learned in order.
- A unit may not appear twice in the same track, including through an ancestor or descendant
  (no overlap). Different tracks may overlap; each keeps its own progress (D17).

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
  day: weekday, Hebrew date, civil date, amount, from, to, learned checkbox.

**Home and Today**

- Home: all tracks with progress and "behind by X days", and a summary of today.
- **Today:** the portion of every track for today, marked directly from the list.

**Custom content** (G9)

- Users create their own books/structures (private), including "new book with N chapters". G9 covers books with one
  level of units; deeper private structures can be added later (the database already supports them).

**Privacy**

- Tracks, progress and custom content are private to their owner.

**Later (not in the first version)**

- Daf Yomi and other fixed cycles; Babylonian Talmud, Mishnah, Shulchan Aruch and more collections.
- Reading the text from Sefaria inside the app.
- Reminders (D21); study-time estimates; streaks.
- Rounds (D2). Weighting the daily portion by text length instead of unit count.
- Sharing between users; user-published templates.

## 2. Database schema

```text
unit_types ◄── content_units (tree) ◄──┬── track_template_items ──► track_templates ◄── tracks
                                        │
auth.users ──► profiles                 ├── track_items ──► tracks ◄── auth.users
                                        └── progress ─────► tracks            (G5)
```

`unit_types` and `content_units` are described in [database.md](../database.md). G4 added:

```sql
create table public.track_templates (
  id             bigint generated always as identity primary key,
  catalog_key    text not null unique,      -- 'tanakh.neviim-ketuvim.annual'
  title_he       text not null,
  description_he text,
  schedule_kind  text not null check (schedule_kind in ('none', 'annual', 'custom', 'fixed_cycle')),
  cycle_start    date,                      -- fixed_cycle only (e.g. Daf Yomi cycle start)
  position       integer not null,          -- order in the catalog
  check ((schedule_kind = 'fixed_cycle') = (cycle_start is not null))
);

create table public.track_template_items (
  template_id bigint references public.track_templates (id) on delete cascade,
  unit_id     bigint not null references public.content_units (id),
  position    integer not null,
  primary key (template_id, position),
  unique (template_id, unit_id)
);

create table public.tracks (
  id            uuid primary key default gen_random_uuid(),   -- appears in URLs: not sequential
  owner_id      uuid not null references auth.users (id) on delete cascade,
  title         text not null check (length(btrim(title)) between 1 and 120),
  template_id   bigint references public.track_templates (id) on delete set null,
  schedule_kind text not null check (schedule_kind in ('none', 'annual', 'custom')),
  start_date    date,                    -- first study day (inclusive)
  end_date      date,                    -- last study day (inclusive)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, owner_id),
  check ((schedule_kind = 'none') = (start_date is null and end_date is null)),
  check (end_date >= start_date)
);

create table public.track_items (
  track_id uuid not null,
  owner_id uuid not null,                -- denormalized for simple, indexed RLS
  unit_id  bigint not null references public.content_units (id) on delete cascade,
  position integer not null,
  primary key (track_id, unit_id),
  foreign key (track_id, owner_id) references public.tracks (id, owner_id) on delete cascade,
  unique (track_id, position) deferrable initially deferred
);
```

Planned for G5:

```sql
create table public.progress (
  track_id     uuid not null,
  owner_id     uuid not null,
  unit_id      bigint not null references public.content_units (id) on delete cascade,
  round        smallint not null default 1 check (round > 0),   -- D2: always 1 for now
  completed_at timestamptz not null default now(),               -- when it was marked (statistics)
  primary key (track_id, unit_id, round),
  foreign key (track_id, owner_id) references public.tracks (id, owner_id) on delete cascade
);
```

Key points:

- **Generic tree** (`parent_id` + `unit_type`): no assumption that a book consists of chapters; a
  single siman is a unit like a whole book.
- **`sort_path`** gives the full tree order without recursive queries. A unit's sequence number in a
  track = item order, then `sort_path` of the leaves below the item.
- **Tracks** carry the schedule; items belong to a track. A template creates one track.
- **No overlap inside a track** is checked by the service (ancestor/descendant via `sort_path`);
  exact duplicates are also blocked by the primary key.
- **Progress is per track and unit** (D17), not per day: a "day" is a view over its units, so marking
  a day and marking its units are the same data. `completed_at` lets statistics show on which days
  the user actually learned; skipped days are computed from the schedule, never stored.
- **`owner_id` is denormalized** for simple, indexed RLS; composite foreign keys guarantee it matches.
- **`catalog_key`** keeps seeds idempotent and stable across environments.
- Room for the future: `progress.round` (D2), `schedule_kind = 'fixed_cycle'` + `cycle_start` (D14),
  `sefaria_ref` (D15).

## 3. Schedule engine

Pure TypeScript functions in the backend, no stored daily rows. Inputs: the ordered leaf units of a
track, `start_date`, `end_date`, the user's completed units.

- **Days:** `D` = the number of study days from `start_date` to `end_date`: every day (D10), or those on
  the chosen days of the week (`tracks.study_days`, D22). The other days stay in the board without units
  and never count as behind.
- **Even spread (D11):** with `N` units, `q = ⌊N/D⌋`, `r = N mod D`: the first `r` days get `q + 1`
  units and the rest get `q`. The last unit falls on the last day.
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

| Table                                                   | `anon`                        | `authenticated`                                                                       |
| ------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------- |
| `unit_types`, `track_templates`, `track_template_items` | read                          | read                                                                                  |
| `content_units`                                         | read where `owner_id is null` | read shared + own; insert/update/delete only where `owner_id = (select auth.uid())`   |
| `tracks`, `track_items`, `progress`                     | none                          | owner only; `track_items` insert also requires the unit to be visible (shared or own) |
| `profiles`                                              | none                          | read/update own row                                                                   |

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

| Endpoint                                               | Purpose                                                                       |
| ------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `GET /api/me`, `PATCH /api/me`                         | Profile                                                                       |
| `GET /api/tracks`                                      | The user's tracks (G4)                                                        |
| `POST /api/tracks`                                     | `{ title, templateKey, schedule }` or `{ title, unitIds, schedule }` (G4)     |
| `GET` / `PATCH` / `DELETE /api/tracks/:trackId`        | One track; `PATCH` renames (G4)                                               |
| `PUT /api/tracks/:trackId/content`                     | Replace the content; progress on removed units is deleted (G8)                |
| `POST /api/tracks/:trackId/restart`                    | Start over: clears progress, custom dates move to today (G8)                  |
| `GET /api/catalog/units/:unitId/progress`              | Where a unit appears in the user's tracks (G8)                                |
| `GET /api/tracks/:trackId/schedule?from=&to=`          | Daily board: date, Hebrew date, amount, from, to, completed; days behind (G5) |
| `PUT` / `DELETE /api/tracks/:trackId/days/:date`       | Mark / unmark a whole day (G5)                                                |
| `PUT /api/tracks/:trackId/days/:date/through`          | Mark everything through a day (G8)                                            |
| `PUT` / `DELETE /api/tracks/:trackId/progress/:unitId` | Mark / unmark one unit (G5)                                                   |
| `GET /api/today`                                       | Today's portion of every track (G5)                                           |
| `GET /api/stats?trackId=&month=`                       | Days with learning, fully completed days, skipped days, month calendar (G6)   |
| `GET /api/catalog/search?q=`                           | Search units by title (G6, public)                                            |
| `GET` / `POST /api/my-books`                           | Private books (G9)                                                            |
| `GET` / `PATCH` / `DELETE /api/my-books/:bookId`       | One private book; `/units` lists its units (G9)                               |

Status codes: `400` invalid input, `401` missing/invalid token, `404` not found **or not owned**
(indistinguishable, so other users' resources are not revealed), `409` overlap inside a track, or
removing private content that a track uses.

## 6. Frontend features

The approved mockup (design canvas, December 2026) defines the screens:

| Area       | Content                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Navigation | Mobile: bottom bar with 5 tabs — בית · היום · קטלוג · סטטיסטיקות · פרופיל. Desktop: side menu + wide content.                                                             |
| Signed out | Landing page and an open catalog; sign-in (Google) is needed only to create a track.                                                                                      |
| Home       | Overview: blue daily card (tracks left today, n/m ring), gold "behind" card with "להשלמה", the track list with overall progress.                                          |
| Today      | Work screen: today's portion of every track, mark directly from the list (then a "כל הכבוד!" screen), tomorrow, quick access to catch-up.                                 |
| Catalog    | Collections and templates; search and filter; a book page with "new track from this book"; shows if the book is in one of the user's tracks.                              |
| New track  | Template (with the mid-year choice, D18) or self-build: choose units/ranges, then the pace (until 29 Elul / until a date / N days) and a name.                            |
| Track view | Progress, gold "behind" card, daily board with "all days / to catch up"; rename, edit content, start over, delete (with confirmation), from "אפשרויות" and at the bottom. |
| Statistics | All tracks or one: overall progress, days with learning, fully completed days, skipped days, month calendar, progress per track.                                          |
| Profile    | Name, sign-out; settings: display name, light/dark, Gregorian date next to the Hebrew date (kept on the device). Daily reminder: later (D21).                             |
| States     | Consistent loading, empty, error and success states. RTL throughout.                                                                                                      |

Implementation: `react-router` (new dependency) with protected routes; `supabase-js` only for auth;
the API client adds the token and handles `401`. Design tokens follow the mockup (light background,
blue primary, green done, gold behind, Heebo).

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
   (`verify_catalog.sql` was removed with the old tables in G10).
4. Existing endpoints keep working during the transition.
5. A final cleanup migration drops `books` / `chapters` and the old endpoints (done in G10).

Every migration is applied to Supabase only via `npm run db:setup` and only after approval. Nothing
destructive happens before the cleanup phase.

## 8. Implementation plan

Each phase is one branch with tests and documentation, and stops for approval.

| #     | Branch                         | Scope                                                                                                      | Verification                                         |
| ----- | ------------------------------ | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| G0    | `docs/generic-tracker-design`  | Design; rename to "מעקב לימודי"; package rename (done)                                                     | `npm run check`                                      |
| G1    | `feature/content-units-schema` | `unit_types`, `content_units` (+ `sefaria_ref`), triggers, RLS, Tanakh seed (incl. Torah), tree validation | PGlite: counts, tree integrity, RLS, depth-5 fixture |
| G2    | `feature/catalog-api`          | Generic catalog endpoints + generalized stats; shared types                                                | API tests                                            |
| G3    | `feature/auth`                 | Google sign-in, `profiles` + trigger, backend JWT verification, `withUser` (RLS), `/api/me`                | Test keys; 401/200; RLS as `authenticated`           |
| G4    | `feature/trackers`             | `tracks`, `track_items`, templates, CRUD API (`/api/tracks`, `/api/catalog/templates`)                     | Two-user isolation; overlap → 409                    |
| G5    | `feature/schedule-progress`    | `progress` (per track), schedule engine (D11), daily board, mark unit/day, days behind, `/api/today`       | Engine unit tests (leap years, N vs D); API tests    |
| G6    | `feature/stats-search`         | Statistics API (days with learning, completed, skipped, month calendar); catalog search                    | API tests                                            |
| G7    | `feature/ui-foundation`        | Design tokens, navigation (5 tabs / side menu), routing, shared components, loading/empty/error states     | Client tests + manual check                          |
| G8    | `feature/ui-screens`           | Landing, Home, Today, Catalog, New track, Track view, Stats, Profile, Settings (per the mockup)            | Client tests + manual flow                           |
| G9    | `feature/custom-content`       | Custom content (API + UI)                                                                                  | Privacy; no cross-user changes                       |
| G10   | `chore/remove-legacy-catalog`  | Drop `books` / `chapters` and old endpoints (done)                                                         | `npm run check`                                      |
| Later | —                              | Babylonian Talmud + Daf Yomi (fixed cycle), Mishnah, Shulchan Aruch, Sefaria text, alerts, rounds          | Data verified against authoritative sources          |
