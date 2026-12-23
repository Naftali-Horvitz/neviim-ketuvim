-- =====================================================================
-- Shared catalog: the Mishnah as a content tree (phase H3).
--   mishnah                          collection  משנה
--   mishnah.seder-<order>            order       (6 orders: זרעים … טהרות)
--   mishnah.<tractate>               tractate    (63 tractates)
--   mishnah.<tractate>.<n>           chapter     (525 chapters)
--   mishnah.<tractate>.<n>.<m>       mishnah     (4,192 mishnayot: the leaves)
--
-- The number of mishnayot in every chapter was taken from Sefaria (api/shape/Mishnah) and is
-- identical, tractate by tractate and chapter by chapter, to @hebcal/learning (mishnayot.json),
-- the data of the Mishnah Yomit cycle (checked on 23 December 2026).
--
-- catalog_key values are stable and must never change: user data will refer to them.
-- sefaria_ref uses Sefaria's English names. No counting level: tracks count mishnayot by default;
-- Perek Yomi counts chapters (its template's study_level).
--
-- Orders have their own keys (mishnah.seder-tahorot) because a tractate may have the name of its
-- order (מסכת טהרות in סדר טהרות).
--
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

drop table if exists pg_temp.mishnah_tractates;
create temp table mishnah_tractates (
  seder        text      not null,
  position     integer   not null,
  slug         text      not null,
  name_he      text      not null,
  sefaria_name text      not null,
  chapters     integer[] not null   -- mishnayot in each chapter
);

insert into mishnah_tractates values
  ('zeraim',  1, 'berakhot', 'ברכות', 'Mishnah Berakhot', '{5,8,6,7,5,8,5,8,5}'),
  ('zeraim',  2, 'peah', 'פאה', 'Mishnah Peah', '{6,8,8,11,8,11,8,9}'),
  ('zeraim',  3, 'demai', 'דמאי', 'Mishnah Demai', '{4,5,6,7,11,12,8}'),
  ('zeraim',  4, 'kilayim', 'כלאים', 'Mishnah Kilayim', '{9,11,7,9,8,9,8,6,10}'),
  ('zeraim',  5, 'sheviit', 'שביעית', 'Mishnah Sheviit', '{8,10,10,10,9,6,7,11,9,9}'),
  ('zeraim',  6, 'terumot', 'תרומות', 'Mishnah Terumot', '{10,6,9,13,9,6,7,12,7,12,10}'),
  ('zeraim',  7, 'maasrot', 'מעשרות', 'Mishnah Maasrot', '{8,8,10,6,8}'),
  ('zeraim',  8, 'maaser-sheni', 'מעשר שני', 'Mishnah Maaser Sheni', '{7,10,13,12,15}'),
  ('zeraim',  9, 'challah', 'חלה', 'Mishnah Challah', '{9,8,10,11}'),
  ('zeraim', 10, 'orlah', 'ערלה', 'Mishnah Orlah', '{9,17,9}'),
  ('zeraim', 11, 'bikkurim', 'ביכורים', 'Mishnah Bikkurim', '{11,11,12,5}'),
  ('moed',  1, 'shabbat', 'שבת', 'Mishnah Shabbat', '{11,7,6,2,4,10,4,7,7,6,6,6,7,4,3,8,8,3,6,5,3,6,5,5}'),
  ('moed',  2, 'eruvin', 'עירובין', 'Mishnah Eruvin', '{10,6,9,11,9,10,11,11,4,15}'),
  ('moed',  3, 'pesachim', 'פסחים', 'Mishnah Pesachim', '{7,8,8,9,10,6,13,8,11,9}'),
  ('moed',  4, 'shekalim', 'שקלים', 'Mishnah Shekalim', '{7,5,4,9,6,6,7,8}'),
  ('moed',  5, 'yoma', 'יומא', 'Mishnah Yoma', '{8,7,11,6,7,8,5,9}'),
  ('moed',  6, 'sukkah', 'סוכה', 'Mishnah Sukkah', '{11,9,15,10,8}'),
  ('moed',  7, 'beitzah', 'ביצה', 'Mishnah Beitzah', '{10,10,8,7,7}'),
  ('moed',  8, 'rosh-hashanah', 'ראש השנה', 'Mishnah Rosh Hashanah', '{9,9,8,9}'),
  ('moed',  9, 'taanit', 'תענית', 'Mishnah Ta''anit', '{7,10,9,8}'),
  ('moed', 10, 'megillah', 'מגילה', 'Mishnah Megillah', '{11,6,6,10}'),
  ('moed', 11, 'moed-katan', 'מועד קטן', 'Mishnah Moed Katan', '{10,5,9}'),
  ('moed', 12, 'chagigah', 'חגיגה', 'Mishnah Chagigah', '{8,7,8}'),
  ('nashim',  1, 'yevamot', 'יבמות', 'Mishnah Yevamot', '{4,10,10,13,6,6,6,6,6,9,7,6,13,9,10,7}'),
  ('nashim',  2, 'ketubot', 'כתובות', 'Mishnah Ketubot', '{10,10,9,12,9,7,10,8,9,6,6,4,11}'),
  ('nashim',  3, 'nedarim', 'נדרים', 'Mishnah Nedarim', '{4,5,11,8,6,10,9,7,10,8,12}'),
  ('nashim',  4, 'nazir', 'נזיר', 'Mishnah Nazir', '{7,10,7,7,7,11,4,2,5}'),
  ('nashim',  5, 'sotah', 'סוטה', 'Mishnah Sotah', '{9,6,8,5,5,4,8,7,15}'),
  ('nashim',  6, 'gittin', 'גיטין', 'Mishnah Gittin', '{6,7,8,9,9,7,9,10,10}'),
  ('nashim',  7, 'kiddushin', 'קידושין', 'Mishnah Kiddushin', '{10,10,13,14}'),
  ('nezikin',  1, 'bava-kamma', 'בבא קמא', 'Mishnah Bava Kamma', '{4,6,11,9,7,6,7,7,12,10}'),
  ('nezikin',  2, 'bava-metzia', 'בבא מציעא', 'Mishnah Bava Metzia', '{8,11,12,12,11,8,11,9,13,6}'),
  ('nezikin',  3, 'bava-batra', 'בבא בתרא', 'Mishnah Bava Batra', '{6,14,8,9,11,8,4,8,10,8}'),
  ('nezikin',  4, 'sanhedrin', 'סנהדרין', 'Mishnah Sanhedrin', '{6,5,8,5,5,6,11,7,6,6,6}'),
  ('nezikin',  5, 'makkot', 'מכות', 'Mishnah Makkot', '{10,8,16}'),
  ('nezikin',  6, 'shevuot', 'שבועות', 'Mishnah Shevuot', '{7,5,11,13,5,7,8,6}'),
  ('nezikin',  7, 'eduyot', 'עדיות', 'Mishnah Eduyot', '{14,10,12,12,7,3,9,7}'),
  ('nezikin',  8, 'avodah-zarah', 'עבודה זרה', 'Mishnah Avodah Zarah', '{9,7,10,12,12}'),
  ('nezikin',  9, 'avot', 'אבות', 'Pirkei Avot', '{18,16,18,22,23,11}'),
  ('nezikin', 10, 'horayot', 'הוריות', 'Mishnah Horayot', '{5,7,8}'),
  ('kodashim',  1, 'zevachim', 'זבחים', 'Mishnah Zevachim', '{4,5,6,6,8,7,6,12,7,8,8,6,8,10}'),
  ('kodashim',  2, 'menachot', 'מנחות', 'Mishnah Menachot', '{4,5,7,5,9,7,6,7,9,9,9,5,11}'),
  ('kodashim',  3, 'chullin', 'חולין', 'Mishnah Chullin', '{7,10,7,7,5,7,6,6,8,4,2,5}'),
  ('kodashim',  4, 'bekhorot', 'בכורות', 'Mishnah Bekhorot', '{7,9,4,10,6,12,7,10,8}'),
  ('kodashim',  5, 'arakhin', 'ערכין', 'Mishnah Arakhin', '{4,6,5,4,6,5,5,7,8}'),
  ('kodashim',  6, 'temurah', 'תמורה', 'Mishnah Temurah', '{6,3,5,4,6,5,6}'),
  ('kodashim',  7, 'keritot', 'כריתות', 'Mishnah Keritot', '{7,6,10,3,8,9}'),
  ('kodashim',  8, 'meilah', 'מעילה', 'Mishnah Meilah', '{4,9,8,6,5,6}'),
  ('kodashim',  9, 'tamid', 'תמיד', 'Mishnah Tamid', '{4,5,9,3,6,3,4}'),
  ('kodashim', 10, 'middot', 'מדות', 'Mishnah Middot', '{9,6,8,7,4}'),
  ('kodashim', 11, 'kinnim', 'קינים', 'Mishnah Kinnim', '{4,5,6}'),
  ('tahorot',  1, 'kelim', 'כלים', 'Mishnah Kelim', '{9,8,8,4,11,4,6,11,8,8,9,8,8,8,6,8,17,9,10,7,3,10,5,17,9,9,12,10,8,4}'),
  ('tahorot',  2, 'oholot', 'אהלות', 'Mishnah Oholot', '{8,7,7,3,7,7,6,6,16,7,9,8,6,7,10,5,5,10}'),
  ('tahorot',  3, 'negaim', 'נגעים', 'Mishnah Negaim', '{6,5,8,11,5,8,5,10,3,10,12,7,12,13}'),
  ('tahorot',  4, 'parah', 'פרה', 'Mishnah Parah', '{4,5,11,4,9,5,12,11,9,6,9,11}'),
  ('tahorot',  5, 'tahorot', 'טהרות', 'Mishnah Tahorot', '{9,8,8,13,9,10,9,9,9,8}'),
  ('tahorot',  6, 'mikvaot', 'מקואות', 'Mishnah Mikvaot', '{8,10,4,5,6,11,7,5,7,8}'),
  ('tahorot',  7, 'niddah', 'נדה', 'Mishnah Niddah', '{7,7,7,7,9,14,5,4,11,8}'),
  ('tahorot',  8, 'makhshirin', 'מכשירין', 'Mishnah Makhshirin', '{6,11,8,10,11,8}'),
  ('tahorot',  9, 'zavim', 'זבים', 'Mishnah Zavim', '{6,4,3,7,12}'),
  ('tahorot', 10, 'tevul-yom', 'טבול יום', 'Mishnah Tevul Yom', '{5,8,6,7}'),
  ('tahorot', 11, 'yadayim', 'ידים', 'Mishnah Yadayim', '{5,4,5,8}'),
  ('tahorot', 12, 'oktzin', 'עוקצים', 'Mishnah Oktzin', '{6,10,12}');

-- Collection
insert into public.content_units (catalog_key, unit_type, title_he, position, sefaria_ref)
values ('mishnah', 'collection', 'משנה', 2, 'Mishnah')
on conflict (catalog_key) do nothing;

-- Orders
insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position, sefaria_ref)
select 'mishnah.seder-' || s.key,
       (select id from public.content_units where catalog_key = 'mishnah'),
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
select 'mishnah.' || t.slug, p.id, 'tractate', t.name_he, t.position, t.sefaria_name
from mishnah_tractates t
join public.content_units p on p.catalog_key = 'mishnah.seder-' || t.seder
order by p.position, t.position
on conflict (catalog_key) do nothing;

-- Chapters (ברכות א׳)
insert into public.content_units
  (catalog_key, parent_id, unit_type, title_he, label_he, number, position, sefaria_ref)
select 'mishnah.' || t.slug || '.' || c.n,
       p.id, 'chapter',
       t.name_he || ' ' || pg_temp.hebrew_numeral(c.n::int),
       pg_temp.hebrew_numeral(c.n::int),
       c.n, c.n,
       t.sefaria_name || ' ' || c.n
from mishnah_tractates t
join public.content_units p on p.catalog_key = 'mishnah.' || t.slug
cross join lateral unnest(t.chapters) with ordinality as c(size, n)
order by p.sort_path, c.n
on conflict (catalog_key) do nothing;

-- Mishnayot (ברכות א׳, ב׳)
insert into public.content_units
  (catalog_key, parent_id, unit_type, title_he, label_he, number, position, sefaria_ref)
select 'mishnah.' || t.slug || '.' || c.n || '.' || m,
       p.id, 'mishnah',
       t.name_he || ' ' || pg_temp.hebrew_numeral(c.n::int) || ', ' || pg_temp.hebrew_numeral(m),
       pg_temp.hebrew_numeral(m),
       m, m,
       t.sefaria_name || ' ' || c.n || ':' || m
from mishnah_tractates t
cross join lateral unnest(t.chapters) with ordinality as c(size, n)
join public.content_units p on p.catalog_key = 'mishnah.' || t.slug || '.' || c.n
cross join lateral generate_series(1, c.size) as m
order by p.sort_path, m
on conflict (catalog_key) do nothing;

drop table pg_temp.mishnah_tractates;
