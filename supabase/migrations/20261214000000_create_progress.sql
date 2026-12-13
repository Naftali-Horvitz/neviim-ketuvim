-- =====================================================================
-- Progress (design: docs/design/generic-learning-tracker.md, phase G5).
--
-- One row per learned unit of a track. Progress is per track (D17): the same unit in two
-- tracks is learned separately. A "day" is a view over its units, so marking a day and marking
-- its units are the same data. completed_at records when the unit was marked (statistics).
-- =====================================================================

create table public.progress (
  track_id     uuid        not null,
  owner_id     uuid        not null,     -- denormalized for simple, indexed RLS
  unit_id      bigint      not null references public.content_units (id) on delete cascade,
  round        smallint    not null default 1 check (round > 0),   -- D2: always 1 for now
  completed_at timestamptz not null default now(),
  primary key (track_id, unit_id, round),
  foreign key (track_id, owner_id) references public.tracks (id, owner_id) on delete cascade
);

comment on table public.progress is 'Learned units, per track.';

create index progress_owner_id_idx on public.progress (owner_id);
create index progress_unit_id_idx on public.progress (unit_id);

alter table public.progress enable row level security;

create policy "Users read their own progress"
  on public.progress for select
  to authenticated
  using (owner_id = (select auth.uid()));

-- The unit must be visible to the user (content_units RLS applies inside the subquery).
create policy "Users record progress on their own tracks"
  on public.progress for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.content_units c where c.id = unit_id)
  );

create policy "Users remove their own progress"
  on public.progress for delete
  to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.progress from anon, authenticated;
grant select, insert, delete on public.progress to authenticated;
