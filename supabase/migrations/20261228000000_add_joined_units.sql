-- =====================================================================
-- Units learned together (design: docs/database.md, track_templates).
--
-- A daily cycle spreads its units evenly over its days, but a few cycles learn two units on one
-- day: the one-chapter daily Rambam reads chapters 4 and 5 of סדר התפילה together, the
-- three-chapter one counts chapters 8 and 9 of הלכות חמץ ומצה as one. joined_units lists the units
-- (of the counting level) that are learned on the same day as the unit before them: the schedule
-- spreads the other units, and each takes the units joined to it along.
-- =====================================================================
alter table public.track_templates
  add column joined_units bigint[] not null default '{}';

comment on column public.track_templates.joined_units is
  'Units learned on the same day as the unit before them (סדר התפילה 5 with 4 in the daily Rambam).';
