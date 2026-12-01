-- =====================================================================
-- Catalog schema: books and chapters of Nevi'im and Ketuvim.
--
-- The catalog is read-only reference data. It is maintained only through
-- migrations and seed scripts; frontend users can read it but never write.
-- =====================================================================

-- ---------------------------------------------------------------------
-- books
-- ---------------------------------------------------------------------
create table public.books (
  id            integer     primary key,
  slug          text        not null,
  name_he       text        not null,
  section       text        not null,
  order_index   integer     not null,
  chapter_count integer     not null,
  created_at    timestamptz not null default now(),

  constraint books_slug_key          unique (slug),
  constraint books_order_index_key   unique (order_index),
  constraint books_slug_format       check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint books_name_he_not_blank check (length(btrim(name_he)) > 0),
  constraint books_section_valid     check (section in ('neviim', 'ketuvim')),
  constraint books_order_index_pos   check (order_index > 0),
  constraint books_chapter_count_pos check (chapter_count > 0)
);

comment on table  public.books               is 'Books of Nevi''im and Ketuvim (read-only catalog).';
comment on column public.books.id            is 'Deterministic, stable ID (does not change between environments).';
comment on column public.books.order_index   is 'Global display order, 1..N across all sections.';
comment on column public.books.chapter_count is 'Number of chapters; must match rows in public.chapters.';

-- Supports "books by section, in order".
create index books_section_order_idx on public.books (section, order_index);

-- ---------------------------------------------------------------------
-- chapters
-- ---------------------------------------------------------------------
create table public.chapters (
  id              integer     primary key,
  book_id         integer     not null references public.books (id) on delete restrict,
  chapter_number  integer     not null,
  global_sequence integer     not null,
  created_at      timestamptz not null default now(),

  -- Also serves as the index for "chapters of a book, in order".
  constraint chapters_book_chapter_key    unique (book_id, chapter_number),
  constraint chapters_global_sequence_key unique (global_sequence),
  constraint chapters_chapter_number_pos  check (chapter_number > 0),
  constraint chapters_global_sequence_pos check (global_sequence > 0),
  -- Deterministic ID scheme: book_id * 1000 + chapter_number.
  constraint chapters_id_deterministic    check (id = book_id * 1000 + chapter_number)
);

comment on table  public.chapters                 is 'Chapters of each book (read-only catalog).';
comment on column public.chapters.id              is 'Deterministic ID: book_id * 1000 + chapter_number.';
comment on column public.chapters.global_sequence is 'Position across the whole catalog, continuous from 1.';

-- ---------------------------------------------------------------------
-- Row Level Security: public read, no writes from API roles.
-- ---------------------------------------------------------------------
alter table public.books    enable row level security;
alter table public.chapters enable row level security;

create policy "Books are publicly readable"
  on public.books for select
  to anon, authenticated
  using (true);

create policy "Chapters are publicly readable"
  on public.chapters for select
  to anon, authenticated
  using (true);

-- No insert/update/delete policies exist, so RLS denies those.
-- Additionally revoke write privileges (TRUNCATE is not covered by RLS).
revoke insert, update, delete, truncate on public.books    from anon, authenticated;
revoke insert, update, delete, truncate on public.chapters from anon, authenticated;
grant select on public.books    to anon, authenticated;
grant select on public.chapters to anon, authenticated;
