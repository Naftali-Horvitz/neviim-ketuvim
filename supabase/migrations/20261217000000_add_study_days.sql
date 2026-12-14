-- =====================================================================
-- Study days: the days of the week on which a track with custom dates is learned
-- (0 = Sunday … 6 = Saturday). The other days of its date range get no units.
-- Existing tracks keep learning every day. Annual plans are fixed, so they always use all days.
-- =====================================================================
alter table public.tracks
  add column study_days smallint[] not null default '{0,1,2,3,4,5,6}',
  add constraint tracks_study_days_valid check (
    cardinality(study_days) between 1 and 7
    and study_days <@ '{0,1,2,3,4,5,6}'::smallint[]
  ),
  add constraint tracks_study_days_custom_only check (
    schedule_kind = 'custom' or study_days @> '{0,1,2,3,4,5,6}'::smallint[]
  );

comment on column public.tracks.study_days is
  'Days of the week with learning: 0 = Sunday … 6 = Saturday.';
