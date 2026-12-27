-- =====================================================================
-- Shared catalog: the Shulchan Aruch as a content tree (phase H5).
--   shulchan-arukh                         collection  שולחן ערוך
--   shulchan-arukh.<part>                  section     (4 parts: אורח חיים … חושן משפט)
--   shulchan-arukh.<part>.<n>              siman       (1,704 simanim)
--   shulchan-arukh.<part>.<n>.<m>          seif        (13,397 se'ifim: the leaves)
--
-- The number of se'ifim in every siman was taken from Sefaria (api/shape/Shulchan_Arukh,_<part>,
-- 27 December 2026); the simanim of each part are the known 697, 403, 178 and 427. In Orach Chayim
-- 1-514 no reading of Dirshu's Daf HaYomi B'Halacha (@hebcal/learning) goes past these counts.
-- Yoreh De'ah 168 and 169 are printed as one siman (קס״ח–קס״ט, 27 se'ifim): Sefaria has no text for
-- 169, so there is no siman 169, and 168 carries both numbers in its label.
--
-- Numerals follow Sefaria: 270-279 are written ע״ר, ער״א … (not רע); other numbers as usual.
-- catalog_key values are stable and must never change: user data will refer to them.
-- No counting level: tracks count se'ifim unless they ask for simanim.
--
-- Idempotent: every insert skips keys that already exist. Safe to run more than once.
-- =====================================================================

-- Hebrew numeral with geresh / gershayim (א׳, ט״ו, ער״ב) for 1..999.
create or replace function pg_temp.hebrew_numeral(n integer) returns text
  language sql immutable
as $$
  select case when length(l) = 1 then l || '׳' else left(l, -1) || '״' || right(l, 1) end
  from (select case when n % 1000 between 270 and 279 then 'ער' || substr(r, 3) else r end as l
        from (select (array['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'])[n / 100 + 1]
                     || case when n % 100 in (15, 16) then 'ט' || case n % 10 when 5 then 'ו' else 'ז' end
                             else (array['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'])[(n % 100) / 10 + 1]
                                  || (array['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'])[n % 10 + 1]
                        end as r) y) x
$$;

drop table if exists pg_temp.sa_parts;
create temp table sa_parts (
  position     integer   not null,
  slug         text      not null,
  name_he      text      not null,
  sefaria_name text      not null,
  simanim      integer[] not null   -- se'ifim in each siman; 0 = printed with the siman before it
);

insert into sa_parts values
  (1, 'orach-chayim', 'אורח חיים', 'Shulchan Arukh, Orach Chayim', '{9,6,17,23,1,4,4,17,6,12,15,3,3,5,6,1,3,3,2,2,4,1,4,6,13,2,11,3,1,5,2,52,5,4,1,3,3,13,10,8,1,3,9,1,2,9,14,1,1,1,9,1,26,3,22,5,2,7,5,5,26,5,9,4,3,10,1,1,2,5,7,5,4,6,6,8,2,1,9,1,2,2,5,1,2,1,3,1,8,27,6,10,4,9,4,2,5,5,3,1,4,5,3,8,1,3,4,12,3,8,3,2,9,9,1,1,5,1,4,1,3,3,6,12,2,4,2,45,2,1,8,2,1,2,14,1,6,1,11,3,8,2,5,4,3,4,8,1,1,5,12,1,22,15,2,1,1,13,20,15,4,10,2,2,2,1,20,17,3,22,5,2,3,8,6,1,5,7,6,5,10,7,12,6,5,2,4,10,2,5,3,2,6,3,3,4,4,1,11,2,4,18,8,13,5,6,1,18,3,2,6,2,3,1,4,14,8,9,10,2,2,4,6,13,10,1,3,3,2,5,1,3,2,2,4,4,1,2,2,17,1,1,2,6,6,5,6,4,4,2,2,7,5,9,3,1,8,1,7,2,4,3,17,10,4,13,3,13,1,2,17,10,7,4,12,5,5,1,7,2,1,7,1,7,7,5,1,10,2,2,6,2,3,5,1,8,5,15,10,1,51,13,27,3,23,14,22,52,5,9,9,10,10,12,13,12,7,19,17,20,19,6,10,15,16,13,4,49,9,11,10,4,3,27,5,13,4,8,7,14,3,1,1,2,19,3,1,1,5,3,1,2,3,2,5,2,3,14,1,3,2,12,36,5,8,15,1,5,1,8,6,19,1,4,4,4,1,5,2,4,7,20,1,2,4,9,1,1,1,2,2,8,3,3,1,2,18,11,11,1,1,1,1,1,9,1,3,4,13,3,1,1,1,2,4,5,1,5,1,2,1,7,4,1,3,4,1,8,2,1,2,2,11,4,1,3,4,2,4,4,2,11,3,8,3,4,12,7,2,7,27,7,9,4,6,3,2,1,6,7,5,7,3,1,3,6,16,10,1,3,3,16,7,1,7,2,2,2,1,1,2,1,1,1,1,1,4,3,10,9,2,1,4,3,4,3,17,20,5,6,7,4,2,4,1,9,7,2,7,11,4,3,8,11,9,3,4,9,5,1,3,4,4,2,2,12,24,2,4,1,8,2,5,3,3,4,16,6,14,8,5,2,3,2,11,5,12,20,2,4,18,12,2,25,2,1,1,1,10,5,5,13,1,1,6,8,3,12,2,3,3,3,1,5,13,16,1,1,3,3,4,9,2,4,5,23,3,5,9,9,8,4,2,1,1,1,3,1,1,3,2,1,1,2,1,4,6,4,1,4,2,10,12,4,2,2,4,10,6,1,6,4,6,5,1,3,4,3,19,13,10,4,10,4,1,2,3,2,8,10,1,1,3,2,9,11,2,22,6,2,15,2,2,1,1,1,1,9,1,3,1,3,3,11,2,1,1,2,1,3,8,2,4,2,3,5,4,1,1,2,2,3,1,3,7,3,2,8,6,18,11,4,4,4,4,8,1}'),
  (2, 'yoreh-deah', 'יורה דעה', 'Shulchan Arukh, Yoreh De''ah', '{14,11,1,7,3,4,1,1,1,3,4,2,6,6,3,12,3,20,8,4,5,2,6,20,3,2,1,24,1,2,4,8,11,10,10,17,7,5,25,6,10,9,6,10,2,6,5,12,5,3,4,7,5,5,13,10,21,12,2,3,33,4,2,21,14,10,6,15,21,6,3,4,6,1,3,6,1,1,3,6,9,5,10,17,3,10,11,2,4,4,8,9,1,9,7,5,3,9,7,4,9,4,7,3,14,2,2,7,2,10,7,16,16,12,3,7,1,13,20,16,7,12,26,27,11,7,4,5,20,10,2,7,7,13,16,1,6,11,15,1,8,15,6,2,9,15,5,12,5,3,14,2,4,2,3,3,3,2,3,23,11,5,3,4,1,3,1,27,0,2,1,6,19,8,8,8,40,3,19,12,12,6,1,12,4,5,14,6,34,54,1,5,1,14,17,13,5,48,13,1,75,9,7,4,2,5,1,5,1,3,4,1,3,2,6,12,48,6,3,23,14,1,4,1,1,3,3,51,9,1,1,20,1,74,6,6,12,23,17,25,9,36,9,18,22,26,4,8,16,5,14,12,12,2,2,6,11,13,6,1,1,7,5,6,13,14,85,12,11,2,7,4,6,7,6,13,1,4,5,2,5,19,5,2,2,23,2,15,6,1,3,13,5,29,7,69,56,2,2,7,15,2,2,1,31,12,3,5,2,3,1,3,7,11,7,6,3,6,4,7,23,5,1,14,2,5,5,3,10,9,146,1,14,48,10,3,1,2,5,39,6,1,2,20,8,1,3,3,4,1,2,4,7,1,1,1,2,3,2,1,5,6,7,7,2,4,6,3,1,1,6,2,9,11,11,4,3,13,5,25,6,5,2,5,3,1,2,2,8,7,3,3,4,6,3,3,2,1,14,2,7,12,10}'),
  (3, 'even-haezer', 'אבן העזר', 'Shulchan Arukh, Even HaEzer', '{14,11,9,37,14,18,23,5,2,7,8,4,14,1,31,6,58,1,2,2,7,20,7,1,10,4,10,23,10,11,9,4,2,4,15,12,27,39,7,8,4,5,2,12,3,8,4,7,3,7,1,1,3,1,7,4,1,2,4,1,2,13,2,6,4,13,11,10,7,12,4,1,9,12,5,13,5,8,3,18,2,8,2,1,19,2,2,12,4,20,5,8,32,7,7,21,2,7,2,16,4,9,8,6,7,2,10,3,4,2,17,18,10,12,10,6,11,19,11,11,8,2,5,9,23,50,13,7,34,22,9,4,3,10,5,7,5,4,18,11,69,19,23,7,10,5,3,2,7,4,1,12,1,24,22,13,10,6,7,8,9,5,8,8,5,9,6,9,56,20,10,16,17,7,14,8,5,22}'),
  (4, 'choshen-mishpat', 'חושן משפט', 'Shulchan Arukh, Choshen Mishpat', '{6,1,4,1,5,1,12,5,8,4,6,20,7,8,5,5,12,6,3,1,1,3,1,1,5,4,2,26,3,14,4,2,18,35,14,2,22,1,17,2,5,15,29,11,23,38,2,1,10,1,7,2,1,5,2,7,2,5,1,12,16,1,2,1,24,42,38,2,6,6,23,45,20,7,25,3,11,8,14,2,32,13,4,5,7,9,39,33,6,16,9,14,18,9,6,6,30,11,8,3,11,5,11,16,6,3,12,21,6,11,24,5,3,7,6,2,7,4,6,2,12,9,15,1,10,23,2,2,22,7,14,6,7,6,2,2,3,8,4,15,20,3,4,4,7,25,5,2,31,7,3,1,20,32,44,7,13,9,4,3,6,7,6,8,1,1,2,2,2,2,17,9,4,5,63,51,5,3,1,1,3,12,9,2,10,2,4,6,1,18,4,16,1,3,11,5,7,15,4,12,2,15,10,11,12,4,21,1,10,3,7,9,2,13,8,14,7,25,6,18,1,4,5,2,6,6,39,20,2,10,28,23,1,4,28,9,2,3,2,4,12,10,25,1,11,17,5,13,5,26,2,2,33,1,9,4,7,2,9,11,4,21,3,8,1,5,27,5,6,3,5,18,18,1,31,6,15,10,6,12,10,1,3,4,10,5,3,2,5,28,28,22,4,6,3,8,1,2,1,4,10,2,15,6,7,8,7,7,5,3,6,20,4,2,4,3,4,1,1,5,2,2,1,1,1,1,2,2,1,5,3,6,8,4,3,4,20,9,11,8,8,1,2,4,2,19,1,8,5,1,1,1,4,6,3,10,3,12,12,10,8,13,11,9,2,4,6,1,11,7,4,3,3,6,9,1,1,9,4,4,1,1,5,4,2,4,1,16,20,12,12,1,4,6,1,10,2,5,5,4,2,1,3,2,3,5,4,2,4,38,7,5,3,2,3,1,7,18,3,44,14,2,4,11,5,1,10}');

-- Simanim: number, position among the part's simanim, se'ifim, and the label (קס״ח–קס״ט when the
-- next siman is printed with it).
drop table if exists pg_temp.sa_simanim;
create temp table sa_simanim as
select p.slug, p.name_he, p.sefaria_name, s.n::int as n, s.size,
       (row_number() over (partition by p.slug order by s.n))::int as position,
       pg_temp.hebrew_numeral(s.n::int)
         || case when p.simanim[s.n + 1] = 0 then '–' || pg_temp.hebrew_numeral(s.n::int + 1) else '' end
         as label
from sa_parts p
cross join lateral unnest(p.simanim) with ordinality as s(size, n)
where s.size > 0;

-- Collection
insert into public.content_units (catalog_key, unit_type, title_he, position, sefaria_ref)
values ('shulchan-arukh', 'collection', 'שולחן ערוך', 4, 'Shulchan Arukh')
on conflict (catalog_key) do nothing;

-- Parts
insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position, sefaria_ref)
select 'shulchan-arukh.' || p.slug,
       (select id from public.content_units where catalog_key = 'shulchan-arukh'),
       'section', p.name_he, p.position, p.sefaria_name
from sa_parts p
order by p.position
on conflict (catalog_key) do nothing;

-- Simanim (אורח חיים ער״ב)
insert into public.content_units
  (catalog_key, parent_id, unit_type, title_he, label_he, number, position, sefaria_ref)
select 'shulchan-arukh.' || s.slug || '.' || s.n,
       p.id, 'siman',
       s.name_he || ' ' || s.label, s.label,
       s.n, s.position,
       s.sefaria_name || ' ' || s.n
from sa_simanim s
join public.content_units p on p.catalog_key = 'shulchan-arukh.' || s.slug
order by p.position, s.position
on conflict (catalog_key) do nothing;

-- Se'ifim (אורח חיים ער״ב, ג׳)
insert into public.content_units
  (catalog_key, parent_id, unit_type, title_he, label_he, number, position, sefaria_ref)
select 'shulchan-arukh.' || s.slug || '.' || s.n || '.' || m,
       p.id, 'seif',
       s.name_he || ' ' || s.label || ', ' || pg_temp.hebrew_numeral(m),
       pg_temp.hebrew_numeral(m),
       m, m,
       s.sefaria_name || ' ' || s.n || ':' || m
from sa_simanim s
join public.content_units p on p.catalog_key = 'shulchan-arukh.' || s.slug || '.' || s.n
cross join lateral generate_series(1, s.size) as m
order by p.sort_path, m
on conflict (catalog_key) do nothing;

drop table pg_temp.sa_simanim;
drop table pg_temp.sa_parts;
