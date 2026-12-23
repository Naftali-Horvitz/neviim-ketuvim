-- =====================================================================
-- Counting level (phase H3): the level by which a track is divided and marked.
--
-- Until now a track always counted the leaves of its content. With the full hierarchy the leaves
-- are often smaller than what people learn by: the Talmud's leaves are amudim but Daf Yomi counts
-- dafim; the Mishnah's leaves are mishnayot but Perek Yomi counts chapters.
--
--   content_units.count_level   on a collection: the level its content is counted by by default
--                               (shown in the catalog, preselected in the new-track form)
--   track_templates.study_level the level of a template's tracks
--   tracks.study_level          the level of the track
--
-- Null everywhere means "the leaves", exactly as before: existing tracks, their progress and the
-- Tanakh (whose leaves are its chapters) do not change.
-- =====================================================================

alter table public.content_units
  add column count_level text references public.unit_types (code);

comment on column public.content_units.count_level is
  'On a collection: the unit type its content is counted by by default (e.g. daf). Null = the leaves.';

alter table public.track_templates
  add column study_level text references public.unit_types (code);

comment on column public.track_templates.study_level is
  'The unit type a track made from this template is divided and marked by. Null = the leaves.';

alter table public.tracks
  add column study_level text references public.unit_types (code);

comment on column public.tracks.study_level is
  'The unit type the track is divided and marked by (daf, chapter, mishnah…). Null = the leaves.';
