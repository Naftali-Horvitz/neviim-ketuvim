-- =====================================================================
-- Daily cycles (design: docs/design/daily-learning-and-reading.md, section 3).
--
-- A fixed-cycle template is learned by everyone at the same pace: its content is spread evenly
-- over `cycle_days` study days from `cycle_start`, and a new cycle starts every `cycle_period`
-- days (929 learns 929 chapters on Sunday-Thursday and starts again four days after it ends).
-- A track that joins a cycle gets ordinary dates, so the schedule engine is unchanged.
-- =====================================================================
alter table public.track_templates
  add column cycle_period integer check (cycle_period > 0),
  add column cycle_days   integer check (cycle_days > 0),
  add column study_days   smallint[] not null default '{0,1,2,3,4,5,6}',
  add constraint track_templates_cycle_fields check (
    (schedule_kind = 'fixed_cycle') = (cycle_period is not null and cycle_days is not null)
  ),
  add constraint track_templates_study_days_valid check (
    cardinality(study_days) between 1 and 7
    and study_days <@ '{0,1,2,3,4,5,6}'::smallint[]
  );

comment on column public.track_templates.cycle_start is
  'Fixed cycles: the start of one cycle; the others start every cycle_period days from it.';
comment on column public.track_templates.cycle_period is
  'Fixed cycles: days from the start of one cycle to the start of the next.';
comment on column public.track_templates.cycle_days is
  'Fixed cycles: the number of study days the content is spread over.';
comment on column public.track_templates.study_days is
  'Fixed cycles: days of the week with learning, 0 = Sunday ... 6 = Saturday.';

alter table public.tracks
  drop constraint tracks_schedule_kind_check,
  add constraint tracks_schedule_kind_check
    check (schedule_kind in ('none', 'annual', 'custom', 'fixed_cycle')),
  drop constraint tracks_study_days_custom_only,
  add constraint tracks_study_days_custom_only check (
    schedule_kind in ('custom', 'fixed_cycle') or study_days @> '{0,1,2,3,4,5,6}'::smallint[]
  );
