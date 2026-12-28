-- =====================================================================
-- Tracks, templates and progress verification (phases G4–G5). Read-only — safe to run any time.
-- Run in the Supabase SQL Editor; every row should show passed = true.
-- =====================================================================

with
template_leaves as (
  select t.catalog_key,
         (select count(*) from public.content_units l
          join public.track_template_items i on i.template_id = t.id
          join public.content_units u on u.id = i.unit_id
          where l.root_id = u.root_id and l.is_leaf and l.sort_path[1:u.depth + 1] = u.sort_path) as leaves
  from public.track_templates t
),
-- A daily cycle learns the same number of units every study day, so that joining it today keeps
-- everyone on the same portion: its units must divide evenly over its study days. Units joined to
-- the unit before them (joined_units) share its place.
cycle_units as (
  select t.cycle_days, cardinality(t.joined_units) as joined,
         (select count(*) from public.content_units l
          join public.track_template_items i on i.template_id = t.id
          join public.content_units u on u.id = i.unit_id
          where l.root_id = u.root_id and l.sort_path[1:u.depth + 1] = u.sort_path
            and case when t.study_level is null then l.is_leaf else l.unit_type = t.study_level end
         ) as units
  from public.track_templates t
  where t.schedule_kind = 'fixed_cycle'
),
rls as (
  select count(*) filter (where c.relrowsecurity) as enabled
  from pg_class c
  where c.oid in ('public.track_templates'::regclass, 'public.track_template_items'::regclass,
                  'public.tracks'::regclass, 'public.track_items'::regclass,
                  'public.progress'::regclass)
)
select check_name, expected, actual, expected = actual as passed
from (
  select 'templates' as check_name, '9' as expected, (select count(*) from public.track_templates)::text as actual
  union all select 'tanakh.annual leaves', '929',
    coalesce((select leaves::text from template_leaves where catalog_key = 'tanakh.annual'), '')
  union all select 'tanakh.neviim-ketuvim.annual leaves', '742',
    coalesce((select leaves::text from template_leaves where catalog_key = 'tanakh.neviim-ketuvim.annual'), '')
  union all select 'daily cycles', '7', (select count(*) from cycle_units)::text
  union all select 'daily cycles divide evenly', '0',
    (select count(*) from cycle_units where units = 0 or (units - joined) % cycle_days <> 0)::text
  union all select 'joined units are units of their template', '0',
    (select count(*) from public.track_templates t, unnest(t.joined_units) j(id)
     where not exists (select 1 from public.content_units l
                       join public.track_template_items i on i.template_id = t.id
                       join public.content_units u on u.id = i.unit_id
                       where l.id = j.id and l.root_id = u.root_id
                         and l.sort_path[1:u.depth + 1] = u.sort_path
                         and l.unit_type = coalesce(t.study_level, l.unit_type)))::text
  union all select 'RLS enabled on track tables', '5', enabled::text from rls
) checks;
