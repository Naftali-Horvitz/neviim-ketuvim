-- =====================================================================
-- Topics of a book: named runs of its units (design: docs/database.md, "content_topics").
--
-- The parts of the Shulchan Aruch are long (697 simanim in Orach Chayim) and are learned by topic:
-- הלכות שבת is simanim 242-344 of Orach Chayim. A topic names a run of consecutive children of a
-- unit, from first_unit_id to last_unit_id; the tree itself is unchanged.
-- Shared content only, read-only for the API roles.
-- =====================================================================
create table public.content_topics (
  id            bigint generated always as identity primary key,
  unit_id       bigint not null references public.content_units (id) on delete cascade,
  position      integer not null check (position > 0),
  title_he      text not null check (char_length(title_he) between 1 and 200),
  first_unit_id bigint not null references public.content_units (id) on delete cascade,
  last_unit_id  bigint not null references public.content_units (id) on delete cascade,
  unique (unit_id, position)
);

comment on table public.content_topics is
  'Named runs of consecutive children of a unit (הלכות שבת: simanim 242-344 of Orach Chayim).';

create index content_topics_first_unit_id_idx on public.content_topics (first_unit_id);
create index content_topics_last_unit_id_idx  on public.content_topics (last_unit_id);

alter table public.content_topics enable row level security;

create policy "Topics are publicly readable"
  on public.content_topics for select
  to anon, authenticated
  using (true);

revoke all on public.content_topics from anon, authenticated;
grant select on public.content_topics to anon, authenticated;
