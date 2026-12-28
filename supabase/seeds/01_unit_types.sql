-- =====================================================================
-- Unit types of the content tree. Idempotent: safe to run again
-- (existing types keep their code; the Hebrew name and is_segment are updated).
-- is_segment: a paragraph of its parent's text on Sefaria (the reading screen).
-- =====================================================================

insert into public.unit_types (code, name_he, is_segment) values
  ('collection', 'אוסף', false),
  ('section',    'חלק', false),
  ('book',       'ספר', false),
  ('order',      'סדר', false),
  ('tractate',   'מסכת', false),
  ('chapter',    'פרק', false),
  ('mishnah',    'משנה', true),
  ('daf',        'דף', false),
  ('siman',      'סימן', false),
  ('seif',       'סעיף', true),
  ('halacha',    'הלכה', true),
  ('mitzvah',    'מצווה', true),
  ('paragraph',  'פסקה', true),
  ('page',       'עמוד', false),
  ('amud',       'עמוד', false),          -- a side of a daf in the Talmud (2a, 2b)
  ('lesson',     'שיעור', false),
  ('custom',     'יחידה', false)
on conflict (code) do update set name_he = excluded.name_he, is_segment = excluded.is_segment;
