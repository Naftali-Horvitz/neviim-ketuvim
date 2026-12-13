-- =====================================================================
-- Tracks and templates (design: docs/design/generic-learning-tracker.md, phase G4).
--
-- A track is one learning plan of a user: ordered content from the catalog plus a
-- schedule. A user has any number of tracks, shown as one list (no tracker container).
-- A template is a predefined track (content + schedule rule) in the shared catalog.
-- Progress (phase G5) is stored per track, so tracks with overlapping content are independent.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Templates (shared, read-only for users; changed only by seeds)
-- ---------------------------------------------------------------------
create table public.track_templates (
  id             bigint generated always as identity primary key,
  catalog_key    text   not null unique,
  title_he       text   not null check (length(btrim(title_he)) between 1 and 120),
  description_he text,
  schedule_kind  text   not null check (schedule_kind in ('none', 'annual', 'custom', 'fixed_cycle')),
  cycle_start    date,
  position       integer not null check (position > 0),

  constraint track_templates_cycle_start check ((schedule_kind = 'fixed_cycle') = (cycle_start is not null))
);

comment on table public.track_templates is 'Predefined tracks (content + schedule rule) in the shared catalog.';

create table public.track_template_items (
  template_id bigint  not null references public.track_templates (id) on delete cascade,
  unit_id     bigint  not null references public.content_units (id),
  position    integer not null check (position > 0),
  primary key (template_id, position),
  unique (template_id, unit_id)
);

create index track_template_items_unit_id_idx on public.track_template_items (unit_id);

-- ---------------------------------------------------------------------
-- Tracks (private to their owner)
-- ---------------------------------------------------------------------
create table public.tracks (
  id            uuid        primary key default gen_random_uuid(),   -- appears in URLs: not sequential
  owner_id      uuid        not null references auth.users (id) on delete cascade,
  title         text        not null check (length(btrim(title)) between 1 and 120),
  template_id   bigint      references public.track_templates (id) on delete set null,
  schedule_kind text        not null check (schedule_kind in ('none', 'annual', 'custom')),
  start_date    date,                    -- first study day (inclusive)
  end_date      date,                    -- last study day (inclusive)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  unique (id, owner_id),                 -- target of the composite foreign key below
  constraint tracks_dates_match_kind check ((schedule_kind = 'none') = (start_date is null and end_date is null)),
  constraint tracks_dates_order check (end_date >= start_date)
);

comment on table public.tracks is 'A user''s learning plan: catalog content plus a schedule.';

create index tracks_owner_id_idx on public.tracks (owner_id);
create index tracks_template_id_idx on public.tracks (template_id);

-- The content of a track, in learning order. A unit may be of any level (a book, a section,
-- a single chapter); a range of chapters is stored as one item per chapter.
create table public.track_items (
  track_id uuid    not null,
  owner_id uuid    not null,             -- denormalized for simple, indexed RLS
  unit_id  bigint  not null references public.content_units (id) on delete cascade,
  position integer not null check (position > 0),
  primary key (track_id, unit_id),
  foreign key (track_id, owner_id) references public.tracks (id, owner_id) on delete cascade,
  unique (track_id, position) deferrable initially deferred
);

create index track_items_owner_id_idx on public.track_items (owner_id);
create index track_items_unit_id_idx on public.track_items (unit_id);

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.track_templates      enable row level security;
alter table public.track_template_items enable row level security;
alter table public.tracks               enable row level security;
alter table public.track_items          enable row level security;

create policy "Templates are publicly readable"
  on public.track_templates for select
  to anon, authenticated
  using (true);

create policy "Template items are publicly readable"
  on public.track_template_items for select
  to anon, authenticated
  using (true);

create policy "Users read their own tracks"
  on public.tracks for select
  to authenticated
  using (owner_id = (select auth.uid()));

create policy "Users create their own tracks"
  on public.tracks for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy "Users update their own tracks"
  on public.tracks for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Users delete their own tracks"
  on public.tracks for delete
  to authenticated
  using (owner_id = (select auth.uid()));

create policy "Users read their own track items"
  on public.track_items for select
  to authenticated
  using (owner_id = (select auth.uid()));

-- The unit must be visible to the user (content_units RLS applies inside the subquery).
create policy "Users add visible units to their own tracks"
  on public.track_items for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.content_units c where c.id = unit_id)
  );

create policy "Users remove items from their own tracks"
  on public.track_items for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- Revoke everything Supabase grants by default, then grant only what is used.
revoke all on public.track_templates, public.track_template_items, public.tracks, public.track_items
  from anon, authenticated;
grant select on public.track_templates, public.track_template_items to anon, authenticated;
grant select, insert, delete on public.tracks, public.track_items to authenticated;
grant update (title, updated_at) on public.tracks to authenticated;
