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

-- Daily cycles (fixed_cycle): everyone learns the same portion on the same day. A cycle starts at
-- cycle_start and again every cycle_period days; its content is spread over cycle_days study days.
-- The dates were checked day by day against @hebcal/learning (docs/database.md).
insert into public.track_templates
  (catalog_key, title_he, description_he, schedule_kind, study_level,
   cycle_start, cycle_period, cycle_days, study_days, position)
values
  ('bavli.daf-yomi',        'דף יומי',          'דף גמרא בכל יום, כל הש״ס בשבע שנים וחצי', 'fixed_cycle', 'daf',
   '2020-01-05', 2711, 2711, '{0,1,2,3,4,5,6}', 3),
  ('mishnah.mishnah-yomit', 'משנה יומית',       'שתי משניות בכל יום',                      'fixed_cycle', 'mishnah',
   '1947-05-20', 2096, 2096, '{0,1,2,3,4,5,6}', 4),
  ('mishnah.perek-yomi',    'פרק יומי במשנה',   'פרק משנה בכל יום',                        'fixed_cycle', 'chapter',
   '2002-02-09', 525,  525,  '{0,1,2,3,4,5,6}', 5),
  ('tanakh.929',            '929',              'פרק תנ״ך בכל יום, ראשון עד חמישי',        'fixed_cycle', null,
   '2018-07-15', 1302, 929,  '{0,1,2,3,4}',     6),
  ('tanakh.nach-yomi',      'נ״ך יומי',         'פרק נביאים וכתובים בכל יום',              'fixed_cycle', null,
   '2007-11-01', 742,  742,  '{0,1,2,3,4,5,6}', 7)
on conflict (catalog_key) do nothing;

insert into public.track_template_items (template_id, unit_id, position)
select t.id, u.id, i.position
from (values
  ('bavli.daf-yomi',        'bavli',          1),
  ('mishnah.mishnah-yomit', 'mishnah',        1),
  ('mishnah.perek-yomi',    'mishnah',        1),
  ('tanakh.929',            'tanakh',         1),
  ('tanakh.nach-yomi',      'tanakh.neviim',  1),
  ('tanakh.nach-yomi',      'tanakh.ketuvim', 2)
) as i(template_key, unit_key, position)
join public.track_templates t on t.catalog_key = i.template_key
join public.content_units   u on u.catalog_key = i.unit_key
on conflict do nothing;

-- The daily Rambam: the Mishneh Torah by chapter, every day, since 29 April 1984 (@hebcal/learning).
-- The one-chapter cycle reads chapters 4 and 5 of סדר התפילה on one day; the three-chapter cycle
-- counts chapters 8 and 9 of הלכות חמץ ומצה as one (joined_units): 1,017 portions either way.
insert into public.track_templates
  (catalog_key, title_he, description_he, schedule_kind, study_level,
   cycle_start, cycle_period, cycle_days, study_days, position)
values
  ('rambam.3-chapters', 'רמב״ם יומי – 3 פרקים', 'שלושה פרקים במשנה תורה בכל יום, כל הספר בשנה',
   'fixed_cycle', 'chapter', '1984-04-29', 339,  339,  '{0,1,2,3,4,5,6}', 8),
  ('rambam.1-chapter',  'רמב״ם יומי – פרק אחד', 'פרק אחד במשנה תורה בכל יום, כל הספר בשלוש שנים',
   'fixed_cycle', 'chapter', '1984-04-29', 1017, 1017, '{0,1,2,3,4,5,6}', 9)
on conflict (catalog_key) do nothing;

update public.track_templates t
set joined_units = array[(select id from public.content_units where catalog_key = j.unit_key)]
from (values
  ('rambam.3-chapters', 'mishneh-torah.leavened-and-unleavened-bread.9'),
  ('rambam.1-chapter',  'mishneh-torah.order-of-prayer.5')
) as j(template_key, unit_key)
where t.catalog_key = j.template_key and t.joined_units = '{}';

insert into public.track_template_items (template_id, unit_id, position)
select t.id, u.id, 1
from public.track_templates t
join public.content_units u on u.catalog_key = 'mishneh-torah'
where t.catalog_key in ('rambam.3-chapters', 'rambam.1-chapter')
on conflict do nothing;
