# Database

Supabase PostgreSQL. The database is the single source of truth for the catalog; only the backend
connects to it. Design: [design/generic-learning-tracker.md](design/generic-learning-tracker.md#2-database-schema).

Two catalogs exist side by side until phase G10:

- **Content tree** (`unit_types`, `content_units`, phase G1): the generic model. Build all new
  features on it.
- **Legacy** (`books`, `chapters`): Tanakh-specific, still used by the current API and UI. Dropped
  in G10 (after approval).

## Files

```text
supabase/
├── migrations/
│   ├── 20261125000000_create_catalog.sql         Legacy books/chapters
│   ├── 20261208000000_create_content_units.sql   unit_types, content_units, tree triggers, RLS
│   ├── 20261208120000_create_profiles.sql        profiles + sign-up trigger, RLS
│   ├── 20261213000000_create_tracks.sql          Templates, tracks, track_items, RLS
│   ├── 20261214000000_create_progress.sql        progress, RLS
│   ├── 20261215000000_allow_track_restart.sql    Updating a track's dates
│   ├── 20261216000000_allow_custom_content.sql   Users write their own content units
│   └── 20261217000000_add_study_days.sql         Study days of custom schedules
├── seeds/                                        Run in filename order; all idempotent
│   ├── 00_legacy_catalog.sql                     Legacy: 34 books, 742 chapters
│   ├── 01_unit_types.sql                         Unit types (book, chapter, daf, siman…)
│   ├── 10_tanakh.sql                             Tanakh tree: 3 sections, 39 books, 929 chapters
│   └── 20_track_templates.sql                    Ready-made plans (Tanakh in a year, …)
├── tests/                                        Read-only checks; every row must pass
│   ├── verify_catalog.sql                        Legacy catalog (13 checks)
│   └── verify_content_units.sql                  Tanakh counts + tree integrity (14 checks)
└── local/emulate_supabase.sql                    Local only (tests, Docker) — never run on Supabase
```

## Content tree

### `unit_types`

Lookup of unit kinds: `code` (PK, `^[a-z][a-z_]*$`) and `name_he`. Seeded values: `collection`,
`section`, `book`, `order`, `tractate`, `chapter`, `mishnah`, `daf`, `siman`, `seif`, `page`,
`lesson`, `custom`.
(The design's `chelek` was folded into `section`, which covers both "חלק" and Torah/Nevi'im/Ketuvim.)

### `content_units`

Every learning unit, as a tree of any depth: Tanakh → section → book → chapter;
Mishnah → order → tractate → chapter → mishnah; Shulchan Aruch → section → siman → seif.

| Column        | Type          | Notes                                                                         |
| ------------- | ------------- | ----------------------------------------------------------------------------- |
| `id`          | `bigint` PK   | Identity                                                                      |
| `catalog_key` | `text`        | Unique, stable key of a shared unit (`tanakh.joshua.1`); null for custom      |
| `owner_id`    | `uuid`        | Null = shared catalog; otherwise the owning user (FK `auth.users`, cascade)   |
| `parent_id`   | `bigint`      | FK → `content_units`, cascade; null for a root (collection)                   |
| `root_id`     | `bigint`      | Top unit of the tree — **trigger**                                            |
| `unit_type`   | `text`        | FK → `unit_types`                                                             |
| `title_he`    | `text`        | 1–200 chars (`בראשית א׳`)                                                     |
| `label_he`    | `text`        | Short label within the parent, ≤ 50 (`א׳`, `קי״ט`)                            |
| `number`      | `integer`     | > 0 where meaningful (chapter 1, daf 2, siman 343)                            |
| `position`    | `integer`     | > 0, order among siblings; unique per parent (deferrable, so swaps work)      |
| `depth`       | `smallint`    | 0 for a root — **trigger**                                                    |
| `sort_path`   | `integer[]`   | Positions from the root; `order by sort_path` = full tree order — **trigger** |
| `is_leaf`     | `boolean`     | True when the unit has no children (the unit marked as learned) — **trigger** |
| `sefaria_ref` | `text`        | Sefaria reference (`Joshua 1`) for a future text integration                  |
| `created_at`  | `timestamptz` | Default `now()`                                                               |

Rules enforced by constraints and triggers:

- Shared units have a `catalog_key` (`^[a-z0-9]+([.-][a-z0-9]+)*$`); custom units must not.
- A child has the same owner as its parent.
- Tree fields are computed from the parent on insert/update; values written by hand are ignored.
  Changing `position` re-computes `sort_path` for the whole subtree.
- Moving a unit to another parent, or changing its owner, is rejected.
- Root positions are unique among shared roots and per owner.
- Deleting a unit deletes its subtree; a parent whose last child is deleted becomes a leaf again.

Indexes: `(root_id, sort_path)` for ordered reads of a tree, `owner_id` (partial), `unit_type`.

### Private books

A book that a user adds (`/api/my-books`) is a root unit of type `book` with `owner_id` = the user, no
`catalog_key`, and one level of leaves (chapters, dapim, simanim, pages or lessons). The tree supports
deeper custom structures; the API does not create them yet.

### Tanakh catalog (`seeds/10_tanakh.sql`)

| Key                 | Type       | Count                                                            |
| ------------------- | ---------- | ---------------------------------------------------------------- |
| `tanakh`            | collection | 1                                                                |
| `tanakh.torah` …    | section    | 3: Torah (5/187), Nevi'im (21/380), Ketuvim (13/362)             |
| `tanakh.<slug>`     | book       | 39 (slugs = legacy `books.slug`, plus `genesis` … `deuteronomy`) |
| `tanakh.<slug>.<n>` | chapter    | 929                                                              |

Chapter labels are Hebrew numerals (`א׳`, `ט״ו`, `ט״ז`, `קי״ט`, `ק״נ`); `sefaria_ref` uses Sefaria's
English book names (`I Samuel 31`). **Catalog keys never change** — user data will refer to them.

## Profiles

### `profiles`

| Column         | Type          | Notes                                  |
| -------------- | ------------- | -------------------------------------- |
| `id`           | `uuid` PK     | = `auth.users.id`, `on delete cascade` |
| `display_name` | `text`        | 1–80 characters                        |
| `created_at`   | `timestamptz` | Default `now()`                        |

Created by the trigger `on_auth_user_created` (after insert on `auth.users`), calling
`handle_new_user()`: Google `full_name`, else `name`, else the e-mail's local part, else `משתמש`
(cut to 80). The function is `SECURITY DEFINER` (the auth service has no rights on `public`), uses
`search_path = ''`, only inserts the new user's own row, and is not executable by API roles. The
migration also creates profiles for users who signed up before it. See [auth.md](auth.md).

## Tracks (G4)

Migration `20261213000000_create_tracks.sql`, seed `seeds/20_track_templates.sql`, verification
`tests/verify_tracks.sql`.

### `track_templates`, `track_template_items`

Predefined tracks in the shared catalog: `catalog_key` (stable, e.g. `tanakh.annual`), Hebrew title
and description, `schedule_kind` (`none`, `annual`, `custom`, `fixed_cycle` + `cycle_start`) and
`position`. Items are catalog units in order. Seeded: **תנ״ך בשנה** (`tanakh`, 929 chapters) and
**נביאים וכתובים בשנה** (`tanakh.neviim` + `tanakh.ketuvim`, 742 chapters).

### `tracks`

| Column          | Type          | Notes                                                                                                  |
| --------------- | ------------- | ------------------------------------------------------------------------------------------------------ |
| `id`            | `uuid` PK     | Random (appears in URLs)                                                                               |
| `owner_id`      | `uuid`        | → `auth.users`, `on delete cascade`                                                                    |
| `title`         | `text`        | 1–120 characters                                                                                       |
| `template_id`   | `bigint`      | → `track_templates`, `on delete set null`                                                              |
| `schedule_kind` | `text`        | `none`, `annual`, `custom`                                                                             |
| `start_date`    | `date`        | First study day; null only for `none`                                                                  |
| `end_date`      | `date`        | Last study day (inclusive); `>= start_date`                                                            |
| `study_days`    | `smallint[]`  | Days of the week with learning, 0 = Sunday … 6 = Saturday; default all. Other values only for `custom` |
| `created_at`    | `timestamptz` |                                                                                                        |
| `updated_at`    | `timestamptz` |                                                                                                        |

### `track_items`

The content of a track in learning order: `(track_id, owner_id, unit_id, position)`, primary key
`(track_id, unit_id)`, unique `(track_id, position)`. A unit may be of any level; a range of
chapters is one item per chapter. The composite foreign key `(track_id, owner_id)` guarantees the
denormalized `owner_id` matches the track. "No unit inside another unit of the same track" is
checked by the backend service (409). Different tracks may share units: progress (G5) is per track.

## Progress (G5)

Migration `20261214000000_create_progress.sql`.

### `progress`

| Column         | Type          | Notes                                              |
| -------------- | ------------- | -------------------------------------------------- |
| `track_id`     | `uuid`        | With `owner_id` → `tracks (id, owner_id)`, cascade |
| `owner_id`     | `uuid`        | Denormalized for RLS                               |
| `unit_id`      | `bigint`      | A leaf of the track → `content_units`, cascade     |
| `round`        | `smallint`    | Always 1 for now (D2)                              |
| `completed_at` | `timestamptz` | When it was marked (for statistics)                |

Primary key `(track_id, unit_id, round)`. One row per learned unit **per track** (D17). There are no
daily rows: the schedule engine computes each day's units from the track's dates, so marking a day
inserts the rows of its units. Rows are only inserted or deleted, never updated.

## Legacy catalog

### `books`

| Column          | Type          | Notes                                            |
| --------------- | ------------- | ------------------------------------------------ |
| `id`            | `integer` PK  | Deterministic: equals `order_index` (1–34)       |
| `slug`          | `text`        | Unique, kebab-case (`samuel-1`, `song-of-songs`) |
| `name_he`       | `text`        | Hebrew name, not blank                           |
| `section`       | `text`        | `neviim` or `ketuvim`                            |
| `order_index`   | `integer`     | Unique, > 0, traditional order                   |
| `chapter_count` | `integer`     | > 0, must match rows in `chapters`               |
| `created_at`    | `timestamptz` | Default `now()`                                  |

### `chapters`

| Column            | Type          | Notes                                                      |
| ----------------- | ------------- | ---------------------------------------------------------- |
| `id`              | `integer` PK  | Deterministic: `book_id * 1000 + chapter_number` (checked) |
| `book_id`         | `integer`     | FK → `books.id`, `on delete restrict`                      |
| `chapter_number`  | `integer`     | > 0; unique together with `book_id`                        |
| `global_sequence` | `integer`     | Unique, > 0; continuous 1–742 in book order                |
| `created_at`      | `timestamptz` | Default `now()`                                            |

21 Nevi'im + 13 Ketuvim, 742 chapters, generated from `books.chapter_count` so the two cannot drift.

## Security (RLS)

- RLS is enabled on every table.
- `unit_types`, `books`, `chapters`: `SELECT` for `anon` and `authenticated`.
- `content_units`: `anon` reads shared units (`owner_id is null`); `authenticated` reads shared
  units and its own (`owner_id = auth.uid()`). Nobody can read another user's custom content.
- `authenticated` may insert, update and delete its **own** units only
  (`20261216000000_allow_custom_content.sql`), and only the columns it needs: update is limited to
  `title_he` and `is_leaf` (the tree triggers run with the user's privileges). Shared units match no
  write policy: the catalog changes only through migrations and seeds. `anon` has only `SELECT`.
- `profiles`: `authenticated` reads its own row and may update only `display_name` of its own row
  (`using` + `with check`); no insert/delete; `anon` has no access.
- `track_templates`, `track_template_items`: `SELECT` for everyone; no writes.
- `tracks`, `track_items`: `authenticated` only, own rows only (`owner_id = auth.uid()`);
  `tracks` allows insert/delete and update of `title`, `updated_at`, `start_date` and `end_date`
  only (the dates, for starting over: `20261215000000_allow_track_restart.sql`); `track_items` allows
  insert (the unit must be visible to the user) and delete; `anon` has no access.
- `progress`: `authenticated` only, own rows only; insert (the unit must be visible) and delete;
  no update; `anon` has no access.
- Trigger functions use `set search_path = ''` and are not executable by `public`.
- The backend connects with a privileged role that bypasses RLS; queries on user data run through
  `withUser` so RLS applies ([auth.md](auth.md#running-queries-as-the-user-withuser)).
- Legacy tables: Supabase's default `REFERENCES` and `TRIGGER` grants remain for
  `anon`/`authenticated` (they cannot change data).

## Applying migrations and seeds

### `npm run db:setup` (recommended)

Uses `DATABASE_URL` from `apps/backend/.env`. In **one transaction**:

1. Creates `supabase_migrations.schema_migrations` if missing (the Supabase CLI's history table).
2. Applies every migration not yet recorded there, in filename order, and records it.
3. Runs every file in `supabase/seeds/`, in filename order (seeds must be idempotent).
4. Runs every `supabase/tests/verify_*.sql`; any failed check rolls everything back.

Non-destructive and safe to repeat (applied migrations are skipped; seeds skip existing rows).

### Manual (Supabase Dashboard → SQL Editor)

1. Paste each pending migration wrapped in `begin;` … `commit;` → Run.
2. Paste each file of `supabase/seeds/` (in filename order) → Run.
3. Paste each `tests/verify_*.sql` → Run; every row must show `passed = true`.

## Supabase setup

1. Create a project at <https://supabase.com/dashboard>; save the database password.
2. Dashboard → **Connect** → copy the **Session pooler** URI into `apps/backend/.env` as
   `DATABASE_URL` (replace the password placeholder; no `?sslmode=`).
3. `npm run db:setup`.
4. Optional: download the CA certificate (Database → Settings → SSL Configuration) and set
   `DATABASE_SSL_CA_FILE`.

## Changing the schema

- Never edit a migration that was already applied. Add a new file
  `supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql`.
- Enable RLS and define policies for every new table in `public`.
- New catalog content: a new idempotent file in `supabase/seeds/` (`on conflict (catalog_key) do
nothing`) and checks in a `tests/verify_*.sql`.
- Update this document and the DB tests.
