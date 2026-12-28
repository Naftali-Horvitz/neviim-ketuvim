-- =====================================================================
-- Shared catalog: the Talmud Bavli as a content tree (phase H3).
--   bavli                         collection  תלמוד בבלי   (counted by daf: count_level)
--   bavli.seder-<order>           order       (6 orders)
--   bavli.<tractate>              tractate    (40: the 37 with Gemara, and Shekalim, Kinnim, Middot)
--   bavli.<tractate>.<daf>        daf         (2,711 dafim: ברכות ב׳)
--   bavli.<tractate>.<daf>a|b     amud        (5,406 amudim, the leaves: ברכות ב׳ ע״א)
--
-- The tractates, their order and their dafim follow the Vilna Shas as Daf Yomi learns it, so a
-- track of the whole collection is exactly one Daf Yomi cycle (2,711 days). Shekalim (from the
-- Yerushalmi) comes after Pesachim; Kinnim (23–25), Tamid (26–33) and Middot (34–37) after Me'ilah.
-- In print, Kinnim starts at 22b and Tamid at 25b; here a daf is a whole page, given to the tractate
-- Daf Yomi gives it, so Me'ilah 22 holds 22b and Kinnim 25 holds 25b.
--
-- Sources, checked on 23 December 2026: the last daf and amud of every tractate with Gemara from
-- Sefaria (api/shape/Bavli); the dafim and the number of amudim of every tractate from
-- @hebcal/learning (bavli.json, amudim.json), the data of its Daf Yomi calculator. They agree.
-- sefaria_ref is left empty for Shekalim, Kinnim and Middot (Sefaria has no Bavli pages for them).
--
-- catalog_key values are stable and must never change: user data will refer to them.
-- Idempotent: every insert skips keys that already exist. Safe to run more than once.
-- =====================================================================

-- Hebrew numeral with geresh / gershayim (א׳, ט״ו, קי״ט) for 1..999.
create or replace function pg_temp.hebrew_numeral(n integer) returns text
  language sql immutable
as $$
  select case when length(l) = 1 then l || '׳' else left(l, -1) || '״' || right(l, 1) end
  from (select (array['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'])[n / 100 + 1]
               || case when n % 100 in (15, 16) then 'ט' || case n % 10 when 5 then 'ו' else 'ז' end
                       else (array['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'])[(n % 100) / 10 + 1]
                            || (array['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'])[n % 10 + 1]
                  end as l) x
$$;

drop table if exists pg_temp.bavli_tractates;
create temp table bavli_tractates (
  seder        text    not null,
  position     integer not null,
  slug         text    not null,
  name_he      text    not null,
  sefaria_name text,              -- null: no Bavli pages in Sefaria
  first_daf    integer not null,
  last_daf     integer not null,
  last_b       boolean not null   -- false: the last daf has only side a
);

insert into bavli_tractates values
  ('zeraim',  1, 'berakhot', 'ברכות', 'Berakhot',  2,  64, false),
  ('moed',  1, 'shabbat', 'שבת', 'Shabbat',  2, 157, true ),
  ('moed',  2, 'eruvin', 'עירובין', 'Eruvin',  2, 105, false),
  ('moed',  3, 'pesachim', 'פסחים', 'Pesachim',  2, 121, true ),
  ('moed',  4, 'shekalim', 'שקלים', null,  2,  22, true ),
  ('moed',  5, 'yoma', 'יומא', 'Yoma',  2,  88, false),
  ('moed',  6, 'sukkah', 'סוכה', 'Sukkah',  2,  56, true ),
  ('moed',  7, 'beitzah', 'ביצה', 'Beitzah',  2,  40, true ),
  ('moed',  8, 'rosh-hashanah', 'ראש השנה', 'Rosh Hashanah',  2,  35, false),
  ('moed',  9, 'taanit', 'תענית', 'Taanit',  2,  31, false),
  ('moed', 10, 'megillah', 'מגילה', 'Megillah',  2,  32, false),
  ('moed', 11, 'moed-katan', 'מועד קטן', 'Moed Katan',  2,  29, false),
  ('moed', 12, 'chagigah', 'חגיגה', 'Chagigah',  2,  27, false),
  ('nashim',  1, 'yevamot', 'יבמות', 'Yevamot',  2, 122, true ),
  ('nashim',  2, 'ketubot', 'כתובות', 'Ketubot',  2, 112, true ),
  ('nashim',  3, 'nedarim', 'נדרים', 'Nedarim',  2,  91, true ),
  ('nashim',  4, 'nazir', 'נזיר', 'Nazir',  2,  66, true ),
  ('nashim',  5, 'sotah', 'סוטה', 'Sotah',  2,  49, true ),
  ('nashim',  6, 'gittin', 'גיטין', 'Gittin',  2,  90, true ),
  ('nashim',  7, 'kiddushin', 'קידושין', 'Kiddushin',  2,  82, true ),
  ('nezikin',  1, 'bava-kamma', 'בבא קמא', 'Bava Kamma',  2, 119, true ),
  ('nezikin',  2, 'bava-metzia', 'בבא מציעא', 'Bava Metzia',  2, 119, false),
  ('nezikin',  3, 'bava-batra', 'בבא בתרא', 'Bava Batra',  2, 176, true ),
  ('nezikin',  4, 'sanhedrin', 'סנהדרין', 'Sanhedrin',  2, 113, true ),
  ('nezikin',  5, 'makkot', 'מכות', 'Makkot',  2,  24, true ),
  ('nezikin',  6, 'shevuot', 'שבועות', 'Shevuot',  2,  49, true ),
  ('nezikin',  7, 'avodah-zarah', 'עבודה זרה', 'Avodah Zarah',  2,  76, true ),
  ('nezikin',  8, 'horayot', 'הוריות', 'Horayot',  2,  14, false),
  ('kodashim',  1, 'zevachim', 'זבחים', 'Zevachim',  2, 120, true ),
  ('kodashim',  2, 'menachot', 'מנחות', 'Menachot',  2, 110, false),
  ('kodashim',  3, 'chullin', 'חולין', 'Chullin',  2, 142, false),
  ('kodashim',  4, 'bekhorot', 'בכורות', 'Bekhorot',  2,  61, false),
  ('kodashim',  5, 'arakhin', 'ערכין', 'Arakhin',  2,  34, false),
  ('kodashim',  6, 'temurah', 'תמורה', 'Temurah',  2,  34, false),
  ('kodashim',  7, 'keritot', 'כריתות', 'Keritot',  2,  28, true ),
  ('kodashim',  8, 'meilah', 'מעילה', 'Meilah',  2,  22, true ),
  ('kodashim',  9, 'kinnim', 'קינים', null, 23,  25, true ),
  ('kodashim', 10, 'tamid', 'תמיד', 'Tamid', 26,  33, true ),
  ('kodashim', 11, 'middot', 'מדות', null, 34,  37, true ),
  ('tahorot',  1, 'niddah', 'נדה', 'Niddah',  2,  73, false);

-- Collection, counted by daf
insert into public.content_units (catalog_key, unit_type, title_he, position, sefaria_ref, count_level)
values ('bavli', 'collection', 'תלמוד בבלי', 3, 'Bavli', 'daf')
on conflict (catalog_key) do nothing;

-- Orders
insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position, sefaria_ref)
select 'bavli.seder-' || s.key,
       (select id from public.content_units where catalog_key = 'bavli'),
       'order', s.title_he, s.position, s.sefaria_ref
from (values
  ('zeraim',   'סדר זרעים',  1, 'Seder Zeraim'),
  ('moed',     'סדר מועד',   2, 'Seder Moed'),
  ('nashim',   'סדר נשים',   3, 'Seder Nashim'),
  ('nezikin',  'סדר נזיקין', 4, 'Seder Nezikin'),
  ('kodashim', 'סדר קדשים',  5, 'Seder Kodashim'),
  ('tahorot',  'סדר טהרות',  6, 'Seder Tahorot')
) as s(key, title_he, position, sefaria_ref)
order by s.position
on conflict (catalog_key) do nothing;

-- Tractates
insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position, sefaria_ref)
select 'bavli.' || t.slug, p.id, 'tractate', t.name_he, t.position, t.sefaria_name
from bavli_tractates t
join public.content_units p on p.catalog_key = 'bavli.seder-' || t.seder
order by p.position, t.position
on conflict (catalog_key) do nothing;

-- Dafim (ברכות ב׳)
insert into public.content_units
  (catalog_key, parent_id, unit_type, title_he, label_he, number, position, sefaria_ref)
select 'bavli.' || t.slug || '.' || d,
       p.id, 'daf',
       t.name_he || ' ' || pg_temp.hebrew_numeral(d),
       pg_temp.hebrew_numeral(d),
       d, d - t.first_daf + 1,
       t.sefaria_name || ' ' || d || 'a'
         || case when d < t.last_daf or t.last_b then '-' || d || 'b' else '' end
from bavli_tractates t
join public.content_units p on p.catalog_key = 'bavli.' || t.slug
cross join lateral generate_series(t.first_daf, t.last_daf) as d
order by p.sort_path, d
on conflict (catalog_key) do nothing;

-- Amudim (ברכות ב׳ ע״א), the leaves
insert into public.content_units
  (catalog_key, parent_id, unit_type, title_he, label_he, position, sefaria_ref)
select 'bavli.' || t.slug || '.' || d || s.side,
       p.id, 'amud',
       t.name_he || ' ' || pg_temp.hebrew_numeral(d) || ' ' || s.label,
       s.label,
       s.position,
       t.sefaria_name || ' ' || d || s.side
from bavli_tractates t
cross join lateral generate_series(t.first_daf, t.last_daf) as d
join public.content_units p on p.catalog_key = 'bavli.' || t.slug || '.' || d
cross join lateral (values ('a', 'ע״א', 1), ('b', 'ע״ב', 2)) as s(side, label, position)
where s.side = 'a' or d < t.last_daf or t.last_b
order by p.sort_path, s.position
on conflict (catalog_key) do nothing;

-- Sefaria has no Me'ilah 22b (the tractate ends on 22a): no text reference for it, so the reading
-- screen skips it. The amud itself stays (removing a unit is a separate decision).
update public.content_units set sefaria_ref = null
where catalog_key = 'bavli.meilah.22b' and sefaria_ref is not null;
update public.content_units set sefaria_ref = 'Meilah 22a'
where catalog_key = 'bavli.meilah.22' and sefaria_ref is distinct from 'Meilah 22a';

drop table pg_temp.bavli_tractates;
