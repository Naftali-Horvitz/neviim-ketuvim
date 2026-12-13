-- =====================================================================
-- Track templates (phase G4). Idempotent: safe to run any number of times.
-- catalog_key values are stable and must never change: user tracks refer to them.
-- =====================================================================

insert into public.track_templates (catalog_key, title_he, description_he, schedule_kind, position)
values
  ('tanakh.annual',                'תנ״ך בשנה',            'כל התנ״ך, מא׳ בתשרי עד כ״ט באלול',          'annual', 1),
  ('tanakh.neviim-ketuvim.annual', 'נביאים וכתובים בשנה',  'נביאים וכתובים, מא׳ בתשרי עד כ״ט באלול',     'annual', 2)
on conflict (catalog_key) do nothing;

insert into public.track_template_items (template_id, unit_id, position)
select t.id, u.id, i.position
from (values
  ('tanakh.annual',                'tanakh',         1),
  ('tanakh.neviim-ketuvim.annual', 'tanakh.neviim',  1),
  ('tanakh.neviim-ketuvim.annual', 'tanakh.ketuvim', 2)
) as i(template_key, unit_key, position)
join public.track_templates t on t.catalog_key = i.template_key
join public.content_units   u on u.catalog_key = i.unit_key
on conflict do nothing;
