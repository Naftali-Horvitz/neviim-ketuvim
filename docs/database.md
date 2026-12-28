# Database

Supabase PostgreSQL. The database is the single source of truth for the catalog; only the backend
connects to it. Design: [design/generic-learning-tracker.md](design/generic-learning-tracker.md#2-database-schema).

All content, shared and private, is one generic tree: `unit_types` and `content_units`.

## Files

```text
supabase/
├── migrations/
│   ├── 20261125000000_create_catalog.sql         Former books/chapters (dropped in 20261218)
│   ├── 20261208000000_create_content_units.sql   unit_types, content_units, tree triggers, RLS
│   ├── 20261208120000_create_profiles.sql        profiles + sign-up trigger, RLS
│   ├── 20261213000000_create_tracks.sql          Templates, tracks, track_items, RLS
│   ├── 20261214000000_create_progress.sql        progress, RLS
│   ├── 20261215000000_allow_track_restart.sql    Updating a track's dates
│   ├── 20261216000000_allow_custom_content.sql   Users write their own content units
│   ├── 20261217000000_add_study_days.sql         Study days of custom schedules
│   ├── 20261218000000_drop_legacy_catalog.sql    Drops the former books/chapters tables
│   ├── 20261223000000_add_study_level.sql        Counting level of collections, templates, tracks
│   ├── 20261224000000_add_fixed_cycles.sql       Daily cycles: cycle rule of templates, fixed_cycle tracks
│   ├── 20261227000000_add_content_topics.sql     Topics of a book (הלכות שבת: simanim 242–344)
│   └── 20261228000000_add_joined_units.sql       Units a daily cycle learns with the unit before them
├── seeds/                                        Run in filename order; all idempotent
│   ├── 01_unit_types.sql                         Unit types (book, chapter, daf, siman…)
│   ├── 10_tanakh.sql                             Tanakh tree: 3 sections, 39 books, 929 chapters
│   ├── 11_mishnah.sql                            Mishnah tree: 6 orders, 63 tractates, 525 chapters, 4,192 mishnayot
│   ├── 12_bavli.sql                              Talmud Bavli tree: 6 orders, 40 tractates, 2,711 dafim, 5,406 amudim
│   ├── 13_shulchan_arukh.sql                     Shulchan Aruch tree: 4 parts, 1,704 simanim, 13,397 se'ifim
│   ├── 14_mishneh_torah.sql                      Mishneh Torah tree: 15 sections, 88 books, 1,018 chapters
│   ├── 15_shulchan_arukh_topics.sql              The 132 topics of the Shulchan Aruch's parts
│   └── 20_track_templates.sql                    Ready-made plans (Tanakh in a year, Daf Yomi, …)
├── tests/                                        Read-only checks; every row must pass
│   ├── verify_content_units.sql                  Catalog counts + tree integrity
│   └── verify_tracks.sql                         Templates (cycles divide evenly) and tracks
└── local/emulate_supabase.sql                    Local only (tests, Docker) — never run on Supabase
```

## Content tree

### `unit_types`

Lookup of unit kinds: `code` (PK, `^[a-z][a-z_]*$`), `name_he`, and `is_segment` (migration
`20261229000000`): true for `mishnah`, `seif`, `halacha`, `mitzvah` and `paragraph`, units that are
paragraphs of their parent's text on Sefaria. The reading screen loads a segment through its
parent ([reading-screen.md](design/reading-screen.md)); texts are never stored.

Seeded values: `collection`, `section`, `book`, `order`, `tractate`, `chapter`, `mishnah`, `daf`,
`amud`, `siman`, `seif`, `halacha`, `mitzvah`, `paragraph`, `page`, `lesson`, `custom`.
(The design's `chelek` was folded into `section`, which covers both "חלק" and Torah/Nevi'im/Ketuvim.)

### `content_units`

Every learning unit, as a tree of any depth: Tanakh → section → book → chapter;
Mishnah → order → tractate → chapter → mishnah; Shulchan Aruch → section → siman → seif;
Mishneh Torah → section → book (הלכות …) → chapter → halacha.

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
| `count_level` | `text`        | On a collection: unit type it is counted by by default (`daf`); null = leaves |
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

**Finding the units inside a unit.** The backend writes "`l` is inside `u`" as a range of `sort_path`
(`inSubtree` in `contentRepository.ts`: from `u`'s path up to its next sibling's), which the
`(root_id, sort_path)` index serves. Under RLS (queries run as the user) PostgreSQL does not use the
index for it, because array comparisons are not _leakproof_, so a search reads the whole table. The
queries therefore skip the search where it is not needed: a unit that is a leaf (a chapter) is its
own only leaf. Tracks made of single chapters and private books of 900 chapters are fast that way;
a track of whole books still searches once per book.

**Counting level.** A track counts the units of its `study_level` (templates have one too), and a
collection's `count_level` is what the catalog counts it by and the default for new tracks. Null
means the leaves, as before the levels existed, so tracks made earlier did not change. The Talmud's
leaves are amudim, but Daf Yomi counts dafim; the Mishnah's leaves are mishnayot, but Perek Yomi
counts chapters. `isCounted` and `countAt` in `contentRepository.ts` write it in SQL; progress is
stored on the units of the level (a daf, not its amudim).

### Private books

A book that a user adds (`/api/my-books`) is a root unit of type `book` with `owner_id` = the user, no
`catalog_key`, and one level of leaves (chapters, dapim, simanim, pages or lessons). The tree supports
deeper custom structures; the API does not create them yet.

### Tanakh catalog (`seeds/10_tanakh.sql`)

| Key                 | Type       | Count                                                |
| ------------------- | ---------- | ---------------------------------------------------- |
| `tanakh`            | collection | 1                                                    |
| `tanakh.torah` …    | section    | 3: Torah (5/187), Nevi'im (21/380), Ketuvim (13/362) |
| `tanakh.<slug>`     | book       | 39 (`genesis` … `chronicles-2`)                      |
| `tanakh.<slug>.<n>` | chapter    | 929                                                  |

Chapter labels are Hebrew numerals (`א׳`, `ט״ו`, `ט״ז`, `קי״ט`, `ק״נ`); `sefaria_ref` uses Sefaria's
English book names (`I Samuel 31`). **Catalog keys never change** — user data will refer to them.

### Mishnah catalog (`seeds/11_mishnah.sql`)

| Key                          | Type       | Count                                |
| ---------------------------- | ---------- | ------------------------------------ |
| `mishnah`                    | collection | 1                                    |
| `mishnah.seder-<order>`      | order      | 6 (`seder-zeraim` … `seder-tahorot`) |
| `mishnah.<tractate>`         | tractate   | 63 (`berakhot` … `oktzin`)           |
| `mishnah.<tractate>.<n>`     | chapter    | 525 (`ברכות א׳`)                     |
| `mishnah.<tractate>.<n>.<m>` | mishnah    | 4,192, the leaves (`ברכות א׳, ב׳`)   |

The number of mishnayot in each chapter comes from Sefaria and is identical, chapter by chapter, to
the data of the Mishnah Yomit cycle in `@hebcal/learning`. Orders have keys of their own
(`seder-…`) because a tractate may share its order's name (טהרות). No counting level: tracks count
mishnayot unless they ask for chapters. Labels are made by a Hebrew-numeral function that the seed
creates for its own session (`pg_temp.hebrew_numeral`, 1–999).

### Talmud Bavli catalog (`seeds/12_bavli.sql`)

| Key                     | Type       | Count                                              |
| ----------------------- | ---------- | -------------------------------------------------- |
| `bavli`                 | collection | 1, `count_level = 'daf'`                           |
| `bavli.seder-<order>`   | order      | 6                                                  |
| `bavli.<tractate>`      | tractate   | 40, in the Daf Yomi order (`berakhot` … `niddah`)  |
| `bavli.<tractate>.<d>`  | daf        | 2,711 (`ברכות ב׳`, `sefaria_ref` `Berakhot 2a-2b`) |
| `bavli.<tractate>.<d>a` | amud       | 5,406, the leaves (`ע״א`, `ע״ב`)                   |

The tractates and their dafim follow the Vilna edition as the Daf Yomi cycle learns it (the same
2,711 dafim as `@hebcal/learning`): Shekalim is the Yerushalmi's 2–22, and Me'ilah runs on into
Kinnim (23–25), Tamid (26–33) and Middot (34–37), each a tractate of its own. A last daf that has
only an amud א has no amud ב (Berakhot ends at 64a, Niddah at 73a). Because the collection is
counted by daf, tracks count dafim unless they ask for amudim, and the catalog shows a tractate's
dafim as a grid.

### Shulchan Aruch catalog (`seeds/13_shulchan_arukh.sql`)

| Key                             | Type       | Count                                                              |
| ------------------------------- | ---------- | ------------------------------------------------------------------ |
| `shulchan-arukh`                | collection | 1                                                                  |
| `shulchan-arukh.<part>`         | section    | 4 (`orach-chayim`, `yoreh-deah`, `even-haezer`, `choshen-mishpat`) |
| `shulchan-arukh.<part>.<n>`     | siman      | 1,704 (697, 402, 178, 427; `אורח חיים ער״ב`)                       |
| `shulchan-arukh.<part>.<n>.<m>` | seif       | 13,397, the leaves (`אורח חיים ער״ב, ג׳`)                          |

The se'ifim of every siman come from Sefaria; in Orach Chayim 1–514 none of the readings of Dirshu's
Daf HaYomi B'Halacha (`@hebcal/learning`) goes beyond them. Yoreh De'ah 168 and 169 are printed as
one siman: there is no siman 169, and 168 is labelled `קס״ח–קס״ט` (27 se'ifim). Numerals follow
Sefaria: 270–279 are `ע״ר`, `ער״א` … (not `רע`). Tracks count se'ifim unless they ask for simanim.

### Mishneh Torah catalog (`seeds/14_mishneh_torah.sql`)

| Key                            | Type       | Count                                                              |
| ------------------------------ | ---------- | ------------------------------------------------------------------ |
| `mishneh-torah`                | collection | 1, counted by chapter (`count_level`)                              |
| `mishneh-torah.<section>`      | section    | 15 (`introduction`, `sefer-madda` … `sefer-shoftim`)               |
| `mishneh-torah.<book>`         | book       | 88 (`human-dispositions`: `הלכות דעות`)                            |
| `mishneh-torah.<book>.<n>`     | chapter    | 1,018 (`הלכות דעות ג׳`)                                            |
| `mishneh-torah.<book>.<n>.<m>` | halacha    | 15,142 (`הלכות דעות ג׳, ה׳`); with the introduction, 15,947 leaves |

The books, their order and their chapters are those of the daily Rambam (`@hebcal/learning`); the
halachot of every chapter come from Sefaria. The four books of the introduction have no chapters:
each is divided into three parts, as the daily Rambam reads them (`מצוות עשה א׳–פ״ג`), and the parts
are chapters. Their leaves are mitzvot (613) and paragraphs (`mitzvah`, `paragraph`); the 5 closing
paragraphs after the negative mitzvot are `סיום א׳–ה׳` of the third part. סדר התפילה has 5 chapters;
the one-chapter cycle reads them in 4 days.

### `content_topics`

A topic of a book: a named run of consecutive children (הלכות שבת is simanim 242–344 of Orach
Chayim). The tree is unchanged; a topic only names a run of it.

| Column          | Type        | Notes                                                |
| --------------- | ----------- | ---------------------------------------------------- |
| `id`            | `bigint` PK | Identity                                             |
| `unit_id`       | `bigint`    | The book (a part of the Shulchan Aruch)              |
| `position`      | `integer`   | Order among the book's topics; unique with `unit_id` |
| `title_he`      | `text`      | `הלכות שבת`                                          |
| `first_unit_id` | `bigint`    | The first child in the topic                         |
| `last_unit_id`  | `bigint`    | The last child in the topic                          |

The topics of the Shulchan Aruch (`seeds/15_shulchan_arukh_topics.sql`) come from Sefaria: 29, 60,
8 and 35 for the four parts, covering every siman once. Topics are whole simanim: where Sefaria
divides a siman between two topics they are one here (Yoreh De'ah 297, Choshen Mishpat 171–175).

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
`position`, and `study_level` (the counting level of its tracks; null = the leaves). Items are
catalog units in order. Seeded: **תנ״ך בשנה** (`tanakh`, 929 chapters) and
**נביאים וכתובים בשנה** (`tanakh.neviim` + `tanakh.ketuvim`, 742 chapters), and seven daily cycles.

A daily cycle (`fixed_cycle`) is a rule, not a list of dates: its content is spread over `cycle_days`
study days (`study_days`, days of the week) from `cycle_start`, and a new cycle starts every
`cycle_period` days. Every cycle learns the same number of units each study day, so the schedule
engine gives each day its portion; a track that joins gets ordinary dates (from the cycle's start, or
from today with the rest of the content), and `verify_tracks.sql` checks that each cycle's units
divide evenly over its study days.

`joined_units` lists the units a cycle learns on the same day as the unit before them: the engine
spreads places, and a joined unit shares the place before it. The one-chapter daily Rambam reads
סדר התפילה 4 and 5 on one day; the three-chapter one counts הלכות חמץ ומצה 8 and 9 as one chapter.
Both have 1,018 chapters in 1,017 places. A track of a cycle takes the joins of its template.

| Key                     | Content          | Level   | `cycle_start` | Period | Study days        | Per day     |
| ----------------------- | ---------------- | ------- | ------------- | ------ | ----------------- | ----------- |
| `bavli.daf-yomi`        | `bavli`          | daf     | 2020-01-05    | 2,711  | every day         | 1 daf       |
| `mishnah.mishnah-yomit` | `mishnah`        | mishnah | 1947-05-20    | 2,096  | every day         | 2 mishnayot |
| `mishnah.perek-yomi`    | `mishnah`        | chapter | 2002-02-09    | 525    | every day         | 1 chapter   |
| `tanakh.929`            | `tanakh`         | leaves  | 2018-07-15    | 1,302  | Sunday – Thursday | 1 chapter   |
| `tanakh.nach-yomi`      | Nevi'im, Ketuvim | leaves  | 2007-11-01    | 742    | every day         | 1 chapter   |
| `rambam.3-chapters`     | `mishneh-torah`  | chapter | 1984-04-29    | 339    | every day         | 3 chapters  |
| `rambam.1-chapter`      | `mishneh-torah`  | chapter | 1984-04-29    | 1,017  | every day         | 1 chapter   |

The portions were compared day by day with `@hebcal/learning` over the current and the next cycle of
each (19,000 days): they are the same; the only difference is a spelling (Nahum / Nachum). 929 rests
four days between cycles (its period is longer than its 929 study days).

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
| `study_level`   | `text`        | → `unit_types`. The type the track is divided and marked by (`daf`, `chapter`); null = the leaves      |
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

## Security (RLS)

- RLS is enabled on every table.
- `unit_types`: `SELECT` for `anon` and `authenticated`.
- `content_units`: `anon` reads shared units (`owner_id is null`); `authenticated` reads shared
  units and its own (`owner_id = auth.uid()`). Nobody can read another user's custom content.
- `authenticated` may insert, update and delete its **own** units only
  (`20261216000000_allow_custom_content.sql`), and only the columns it needs: update is limited to
  `title_he` and `is_leaf` (the tree triggers run with the user's privileges). Shared units match no
  write policy: the catalog changes only through migrations and seeds. `anon` has only `SELECT`.
- `profiles`: `authenticated` reads its own row and may update only `display_name` of its own row
  (`using` + `with check`); no insert/delete; `anon` has no access.
- `content_topics`: `SELECT` for everyone; no writes.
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
