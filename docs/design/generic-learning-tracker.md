# Design: Generic Learning Tracker

| Status   | Approved — implementation in phases (see [Implementation plan](#7-implementation-plan)) |
| -------- | --------------------------------------------------------------------------------------- |
| Product  | **מעקב לימודי** (Learning Tracker)                                                      |
| Replaces | The Nevi'im/Ketuvim-only tracker (F1–F2)                                                |

The product changes from a dedicated Tanakh tracker into a generic, multi-user learning tracker.
Each user manages multiple independent trackers built from a shared catalog and/or their own
content. The existing Nevi'im/Ketuvim catalog becomes the first catalog collection and template —
it is no longer the whole application.

The architecture stays as agreed: React + Vite frontend → Express backend → Supabase PostgreSQL,
with Supabase Auth. The frontend never talks to PostgreSQL.

## Decisions log

| #   | Decision                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------ |
| D1  | Sign-in with **Google only** (Supabase Auth, Google provider).                                                           |
| D2  | Repeated learning ("rounds") is **not** implemented now, but the schema supports it (`progress.round`).                  |
| D3  | The catalog includes the **Torah** as well: Tanakh = 39 books, 929 chapters.                                             |
| D4  | npm packages renamed from `@neviim-ketuvim/*` to `@learning-tracker/*`. The GitHub repository name is unchanged.         |
| D5  | Study schedule (dates, daily quotas, ahead/behind) is **deferred**; nothing in the design blocks adding it later.        |
| D6  | One generic content tree (`content_units`) instead of book/chapter tables.                                               |
| D7  | User data is accessed by the backend **through RLS** (`set local role authenticated` + JWT claims), not by bypassing it. |

## 1. Product requirements

**Users**

- Sign in with Google (Supabase Auth). Each user has a basic profile (display name).

**Shared catalog**

- Collections of learning content as a tree of any depth, for example:
  - Tanakh → Section → Book → Chapter
  - Mishnah → Order → Tractate → Chapter → Mishnah
  - Talmud → Tractate → Daf
- Publicly readable. Changed only by migrations/seeds — never by users.

**Templates**

- A template is a predefined selection of catalog units (for example "Nevi'im and Ketuvim").
- Any number of trackers can be created from the same template.

**Trackers**

- Title, description, optional source template.
- An ordered list of items; each item is any unit of the tree (a whole collection, a section, a
  book or a single chapter). Users add, remove and reorder items.
- A unit may not appear in a tracker together with one of its ancestors or descendants (no overlap).

**Progress**

- Users mark **leaf** units (chapter, mishnah, daf…) as completed; a whole book (all leaves below a
  unit) can be marked in one action.
- Progress belongs to one user and one tracker; it never affects another tracker.
- Per tracker: percentage overall and per item, and the next unit to learn. Overall summary across
  trackers.
- Future (D2): multiple rounds of the same content.

**Custom content**

- Users create their own books/structures (private to them), including a shortcut
  "new book with N chapters".

**Privacy**

- Trackers, progress and custom content are private to their owner. No user can read or modify
  another user's data.

**Out of scope for now:** study schedule (D5), sharing between users, user-published templates.

## 2. Database schema

```text
unit_types ◄── content_units (tree: parent_id) ◄──┬── tracker_template_items ──► tracker_templates
                     ▲                             │
auth.users ──► profiles                            ├── tracker_items ──► trackers ◄── auth.users
     └──► content_units.owner_id (custom content)  └── progress ───────► trackers
```

```sql
-- Unit types (lookup): collection, section, book, order, tractate, chapter, mishnah, daf, custom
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
  label_he    text,                   -- short label within the parent: 'א', 'ב.', 'פרק ג'
  number      integer,                -- numeric value where meaningful (chapter 1, daf 2)
  position    integer not null check (position > 0),     -- order among siblings
  depth       smallint not null,
  sort_path   integer[] not null,     -- positions from root to this unit; ORDER BY sort_path = full tree order
  is_leaf     boolean not null default true,             -- maintained by trigger
  created_at  timestamptz not null default now(),
  check ((owner_id is null) = (catalog_key is not null)),
  unique (parent_id, position) deferrable initially deferred
);
-- Indexes: parent_id, owner_id, (root_id, sort_path).
-- Trigger: a child must have the same owner as its parent; sets root_id, depth, sort_path, is_leaf.

create table public.tracker_templates (
  id             bigint generated always as identity primary key,
  catalog_key    text not null unique,      -- 'tanakh.neviim-ketuvim'
  title_he       text not null,
  description_he text
);

create table public.tracker_template_items (
  template_id bigint references public.tracker_templates (id) on delete cascade,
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
  template_id bigint references public.tracker_templates (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, owner_id)                  -- target of the composite foreign keys below
);

create table public.tracker_items (
  id         bigint generated always as identity primary key,
  tracker_id uuid not null,
  owner_id   uuid not null,
  unit_id    bigint not null references public.content_units (id) on delete cascade,
  position   integer not null,
  foreign key (tracker_id, owner_id) references public.trackers (id, owner_id) on delete cascade,
  unique (tracker_id, unit_id),
  unique (tracker_id, position) deferrable initially deferred
);

create table public.progress (
  tracker_id   uuid not null,
  owner_id     uuid not null,
  unit_id      bigint not null references public.content_units (id) on delete cascade,
  round        smallint not null default 1 check (round > 0),   -- D2: rounds, always 1 for now
  completed_at timestamptz not null default now(),
  primary key (tracker_id, unit_id, round),
  foreign key (tracker_id, owner_id) references public.trackers (id, owner_id) on delete cascade
);
-- Indexes on every foreign key column (owner_id, unit_id).
```

Key points:

- **Generic tree** (`parent_id` + `unit_type`): no assumption that a book consists of chapters.
- **`sort_path`** gives the full tree order without recursive queries. The old "global sequence"
  becomes a per-tracker position: tracker item order, then `sort_path`.
- **`owner_id` is denormalized** into `tracker_items` and `progress` for simple, indexed RLS; the
  composite foreign key to `trackers (id, owner_id)` guarantees it matches the tracker's owner.
- **`catalog_key`** replaces fixed numeric IDs: seeds stay idempotent and stable across
  environments while `id` uses `identity`.
- Room for the future: `progress.round` (D2); a schedule (D5) can be added as new tables
  referencing `trackers`.

## 3. Row Level Security

| Table                                                       | `anon`                        | `authenticated`                                                                     |
| ----------------------------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------- |
| `unit_types`, `tracker_templates`, `tracker_template_items` | read                          | read                                                                                |
| `content_units`                                             | read where `owner_id is null` | read shared + own; insert/update/delete only where `owner_id = (select auth.uid())` |
| `trackers`                                                  | none                          | all operations only where `owner_id = (select auth.uid())`                          |
| `tracker_items`, `progress`                                 | none                          | owner only; `with check` also requires the unit to be visible (shared or own)       |
| `profiles`                                                  | none                          | read/update own row                                                                 |

- Use `(select auth.uid())`, not `auth.uid()`, so it is evaluated once per query.
- Write privileges are explicitly revoked from `anon` on every table.

**Backend and RLS (D7).** The backend connects as a privileged role, which bypasses RLS. Every query
on user data therefore runs in a transaction that starts with `set local role authenticated` and
`set_config('request.jwt.claims', …, true)` — the same mechanism Supabase uses. Authorization is
enforced twice: in the services and by RLS in the database. Tests emulate `auth.uid()` and
`auth.users` in PGlite.

## 4. API design

All endpoints under `/api`, same envelope (`{ data }` / `{ error }`). Authenticated endpoints
require `Authorization: Bearer <Supabase access token>`; the backend verifies the JWT.

**Public**

| Endpoint                              | Returns                                 |
| ------------------------------------- | --------------------------------------- |
| `GET /api/health`                     | Backend + database status (exists)      |
| `GET /api/catalog/collections`        | Top-level shared collections            |
| `GET /api/catalog/units/:id`          | A unit with its ancestors (breadcrumbs) |
| `GET /api/catalog/units/:id/children` | Child units                             |
| `GET /api/catalog/templates`, `/:id`  | Templates and their items               |
| `GET /api/catalog/stats`              | Catalog statistics (generalized)        |

**Authenticated**

| Endpoint                                            | Purpose                                                        |
| --------------------------------------------------- | -------------------------------------------------------------- |
| `GET /api/me`, `PATCH /api/me`                      | Profile                                                        |
| `GET /api/trackers`                                 | User's trackers with progress summary                          |
| `POST /api/trackers`                                | `{ title, description?, templateId? }` — copies template items |
| `GET` / `PATCH` / `DELETE /api/trackers/:id`        | One tracker                                                    |
| `POST /api/trackers/:id/items`                      | `{ unitId }`; `409` on overlap                                 |
| `DELETE /api/trackers/:id/items/:itemId`            | Remove an item                                                 |
| `PUT /api/trackers/:id/items/order`                 | `{ itemIds: [...] }`                                           |
| `GET /api/trackers/:id/tree?parentId=`              | Tracker content tree with completion flags and counts          |
| `PUT` / `DELETE /api/trackers/:id/progress/:unitId` | Mark / unmark a leaf                                           |
| `POST /api/trackers/:id/progress/bulk`              | `{ unitId, completed }` — all leaves below a unit              |
| `GET /api/trackers/:id/progress`                    | Overall and per-item percentage                                |
| `GET /api/trackers/:id/next`                        | Next uncompleted unit                                          |
| `GET /api/progress/summary`                         | Summary across all trackers                                    |
| `POST /api/units`                                   | Custom content: `{ parentId?, unitType, title, childCount? }`  |
| `PATCH` / `DELETE /api/units/:id`                   | Edit / delete own custom content                               |
| `PUT /api/units/:id/children/order`                 | Reorder children                                               |

Status codes: `400` invalid input, `401` missing/invalid token, `404` not found **or not owned**
(indistinguishable, so other users' resources are not revealed), `409` overlap.

## 5. Frontend features

| Feature              | Content                                                                                                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication       | "Sign in with Google", sign-out. `supabase-js` is used **only** for auth (publishable key); the access token is sent to the backend. All data still comes from the API. |
| Routing              | `react-router` (new dependency); protected routes                                                                                                                       |
| Dashboard            | Tracker list with progress bars, overall summary, "next up" per tracker                                                                                                 |
| Create tracker       | Empty or from a template; title and description                                                                                                                         |
| Tracker page         | Collapsible tree, mark leaves, mark a whole book, per-item percentage, next unit                                                                                        |
| Edit tracker content | Catalog browser to add items; remove; reorder (buttons first, drag later)                                                                                               |
| Custom content       | "New book with N chapters", simple tree editor                                                                                                                          |
| API client           | Adds the token to every request; handles `401`                                                                                                                          |

The ESLint rule that blocks `@supabase/*` in the frontend will be narrowed to allow
`@supabase/supabase-js` only in `src/lib/auth/`.

## 6. Migration strategy

The Tanakh catalog becomes the first collection of the shared catalog:

```text
תנ״ך (collection, key: tanakh)
├── תורה   (section, tanakh.torah,   position 1) ── 5 books  ── 187 chapters
├── נביאים (section, tanakh.neviim,  position 2) ── 21 books ── 380 chapters
└── כתובים (section, tanakh.ketuvim, position 3) ── 13 books ── 362 chapters
                                                    39 books    929 chapters
```

- Stable keys: book `tanakh.<slug>` (existing slugs kept), chapter `tanakh.<slug>.<n>`.
- Templates:
  - **נביאים וכתובים** (`tanakh.neviim-ketuvim`): items = the Nevi'im and Ketuvim sections —
    34 books, 742 chapters (the original product).
  - **תנ״ך שלם** (`tanakh.full`): item = the Tanakh collection — 39 books, 929 chapters.
- "תשפ״ז" is no longer in code: "נביאים וכתובים תשפ״ז" is a tracker a user creates from the template.
- The code does not know about Tanakh. Tests also use a synthetic Mishnah-like tree (depth 5) to
  prove the model is generic.

Steps (there is no user data yet, so the migration is simple):

1. A **new** migration creates the new tables and RLS (the applied migration is never edited).
   `books` / `chapters` stay for now.
2. Seeds split into files: `supabase/seeds/01_unit_types.sql`, `10_tanakh.sql`,
   `50_templates.sql`; `db:setup` runs them in order.
3. `verify_catalog.sql` is generalized: the same counts on the new model plus tree-integrity checks.
4. Existing endpoints keep working during the transition.
5. A final cleanup migration drops `books` / `chapters` and the old endpoints — only after approval.

Every migration is applied to Supabase only via `npm run db:setup` and only after approval. Nothing
destructive happens before the cleanup phase.

## 7. Implementation plan

Each phase is one branch with tests and documentation, and stops for approval.

| #     | Branch                                                            | Scope                                                                                       | Verification                                         |
| ----- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| G0    | `docs/generic-tracker-design`                                     | This document; rename to "מעקב לימודי"; package rename; docs updated                        | `npm run check`                                      |
| G1    | `feature/content-units-schema`                                    | `unit_types`, `content_units`, triggers, RLS, Tanakh seed (incl. Torah), tree validation    | PGlite: counts, tree integrity, RLS, depth-5 fixture |
| G2    | `feature/catalog-api`                                             | Generic catalog endpoints + generalized stats; shared types                                 | API tests                                            |
| G3    | `feature/auth`                                                    | Google sign-in, `profiles` + trigger, backend JWT verification, `withUser` (RLS), `/api/me` | Test keys; 401/200; RLS as `authenticated`           |
| G4    | `feature/trackers`                                                | `trackers`, `tracker_items`, templates, CRUD API                                            | Two-user isolation; overlap → 409                    |
| G5    | `feature/tracker-progress`                                        | Progress: mark, bulk, summary, next                                                         | Trackers independent; percentages                    |
| G6    | `feature/trackers-ui`                                             | Dashboard, create tracker, tracker page                                                     | Client tests + manual flow                           |
| G7    | `feature/tracker-content-editing`                                 | Add/remove/reorder tracker content (UI + API)                                               | Order persisted                                      |
| G8    | `feature/custom-content`                                          | Custom content (API + UI)                                                                   | Privacy; no cross-user changes                       |
| G9    | `chore/remove-legacy-catalog`                                     | Drop `books` / `chapters` and old endpoints                                                 | `npm run check`                                      |
| Later | `feature/catalog-mishnah`, `…-talmud`, rounds (D2), schedule (D5) | Additional collections and features                                                         | Counts against the source                            |
