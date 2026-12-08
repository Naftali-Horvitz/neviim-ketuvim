# Database

> **Legacy schema.** `books` and `chapters` are Tanakh-specific. They are replaced by the generic
> content tree in phase G1 and dropped in G10 (after approval).
> See [design/generic-learning-tracker.md](design/generic-learning-tracker.md#2-database-schema).

Supabase PostgreSQL. The database is the single source of truth for the catalog; only the backend
connects to it.

## Files

```text
supabase/
├── migrations/20261125000000_create_catalog.sql   Schema: tables, constraints, index, RLS, grants
├── seeds/00_legacy_catalog.sql                    Catalog data: 34 books, 742 chapters (idempotent)
└── tests/verify_catalog.sql                       Read-only verification (13 checks, all must pass)
```

## Schema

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

Index: `(section, order_index)`.

### `chapters`

| Column            | Type          | Notes                                                      |
| ----------------- | ------------- | ---------------------------------------------------------- |
| `id`              | `integer` PK  | Deterministic: `book_id * 1000 + chapter_number` (checked) |
| `book_id`         | `integer`     | FK → `books.id`, `on delete restrict`                      |
| `chapter_number`  | `integer`     | > 0; unique together with `book_id`                        |
| `global_sequence` | `integer`     | Unique, > 0; continuous 1–742 in book order                |
| `created_at`      | `timestamptz` | Default `now()`                                            |

Examples: Joshua 1 → id `1001`, sequence `1`; Psalms 23 → id `22023`; Chronicles II 36 → id `34036`,
sequence `742`.

## Catalog contents

21 Neviim: Joshua … Malachi (Twelve Minor Prophets as separate books); 13 Ketuvim: Psalms, Proverbs,
Job, Song of Songs, Ruth, Lamentations, Ecclesiastes, Esther, Daniel, Ezra, Nehemiah,
Chronicles I, Chronicles II. 742 chapters total. Chapters are generated in `seeds/00_legacy_catalog.sql` from
`books.chapter_count`, so the two cannot drift.

## Security (RLS)

- RLS enabled on both tables.
- Policies: `SELECT` for `anon` and `authenticated`; no insert/update/delete policies.
- `insert`, `update`, `delete`, `truncate` revoked from `anon` and `authenticated`.
- The catalog changes only through migrations/seed.
- Note: Supabase's default `REFERENCES` and `TRIGGER` grants remain for `anon`/`authenticated`
  (they cannot change data); can be revoked in a future migration if desired.

## Applying migrations and seed

### `npm run db:setup` (recommended)

Uses `DATABASE_URL` from `apps/backend/.env`. In **one transaction**:

1. Creates `supabase_migrations.schema_migrations` if missing (the Supabase CLI's history table).
2. Applies every migration not yet recorded there, in filename order, and records it.
3. Runs every file in `supabase/seeds/`, in filename order (seeds must be idempotent).
4. Runs every `supabase/tests/verify_*.sql`; any failed check rolls everything back.

Non-destructive and safe to repeat (applied migrations are skipped; the seed uses
`on conflict do nothing`).

### Manual (Supabase Dashboard → SQL Editor)

1. Paste the migration wrapped in `begin;` … `commit;` → Run.
2. Paste each file of `supabase/seeds/` (in filename order) → Run.
3. Paste `tests/verify_catalog.sql` → Run; every row must show `passed = true`.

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
- Update this document, the DB tests and, if needed, `verify_catalog.sql`.
