-- =====================================================================
-- Unit types of the content tree. Idempotent: safe to run again
-- (existing types keep their code; the Hebrew name is updated).
-- =====================================================================

insert into public.unit_types (code, name_he) values
  ('collection', 'אוסף'),
  ('section',    'חלק'),
  ('book',       'ספר'),
  ('order',      'סדר'),
  ('tractate',   'מסכת'),
  ('chapter',    'פרק'),
  ('mishnah',    'משנה'),
  ('daf',        'דף'),
  ('siman',      'סימן'),
  ('seif',       'סעיף'),
  ('page',       'עמוד'),
  ('lesson',     'שיעור'),
  ('custom',     'יחידה')
on conflict (code) do update set name_he = excluded.name_he;
