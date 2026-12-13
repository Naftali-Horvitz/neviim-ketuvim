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
rls as (
  select count(*) filter (where c.relrowsecurity) as enabled
  from pg_class c
  where c.oid in ('public.track_templates'::regclass, 'public.track_template_items'::regclass,
                  'public.tracks'::regclass, 'public.track_items'::regclass,
                  'public.progress'::regclass)
)
select check_name, expected, actual, expected = actual as passed
from (
  select 'templates' as check_name, '2' as expected, (select count(*) from public.track_templates)::text as actual
  union all select 'tanakh.annual leaves', '929',
    coalesce((select leaves::text from template_leaves where catalog_key = 'tanakh.annual'), '')
  union all select 'tanakh.neviim-ketuvim.annual leaves', '742',
    coalesce((select leaves::text from template_leaves where catalog_key = 'tanakh.neviim-ketuvim.annual'), '')
  union all select 'RLS enabled on track tables', '5', enabled::text from rls
) checks;
