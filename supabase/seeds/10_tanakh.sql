-- =====================================================================
-- Shared catalog: Tanakh as a content tree (phase G1).
--   tanakh                    collection  תנ״ך
--   tanakh.torah|neviim|ketuvim  section
--   tanakh.<book>             book        (39 books)
--   tanakh.<book>.<n>         chapter     (929 chapters)
--
-- catalog_key values are stable and must never change: user data will refer to them.
-- Book slugs match the legacy books.slug. sefaria_ref uses Sefaria's English names.
--
-- Idempotent: every insert skips keys that already exist. Safe to run more than once.
-- =====================================================================

drop table if exists pg_temp.tanakh_books;
create temp table tanakh_books (
  section       text     not null,
  position      integer  not null,
  slug          text     not null,
  name_he       text     not null,
  sefaria_name  text     not null,
  chapter_count integer  not null
);

insert into tanakh_books values
  -- Torah
  ('torah',    1, 'genesis',       'בראשית',       'Genesis',        50),
  ('torah',    2, 'exodus',        'שמות',         'Exodus',         40),
  ('torah',    3, 'leviticus',     'ויקרא',        'Leviticus',      27),
  ('torah',    4, 'numbers',       'במדבר',        'Numbers',        36),
  ('torah',    5, 'deuteronomy',   'דברים',        'Deuteronomy',    34),
  -- Nevi'im
  ('neviim',   1, 'joshua',        'יהושע',        'Joshua',         24),
  ('neviim',   2, 'judges',        'שופטים',       'Judges',         21),
  ('neviim',   3, 'samuel-1',      'שמואל א',      'I Samuel',       31),
  ('neviim',   4, 'samuel-2',      'שמואל ב',      'II Samuel',      24),
  ('neviim',   5, 'kings-1',       'מלכים א',      'I Kings',        22),
  ('neviim',   6, 'kings-2',       'מלכים ב',      'II Kings',       25),
  ('neviim',   7, 'isaiah',        'ישעיהו',       'Isaiah',         66),
  ('neviim',   8, 'jeremiah',      'ירמיהו',       'Jeremiah',       52),
  ('neviim',   9, 'ezekiel',       'יחזקאל',       'Ezekiel',        48),
  ('neviim',  10, 'hosea',         'הושע',         'Hosea',          14),
  ('neviim',  11, 'joel',          'יואל',         'Joel',            4),
  ('neviim',  12, 'amos',          'עמוס',         'Amos',            9),
  ('neviim',  13, 'obadiah',       'עובדיה',       'Obadiah',         1),
  ('neviim',  14, 'jonah',         'יונה',         'Jonah',           4),
  ('neviim',  15, 'micah',         'מיכה',         'Micah',           7),
  ('neviim',  16, 'nahum',         'נחום',         'Nahum',           3),
  ('neviim',  17, 'habakkuk',      'חבקוק',        'Habakkuk',        3),
  ('neviim',  18, 'zephaniah',     'צפניה',        'Zephaniah',       3),
  ('neviim',  19, 'haggai',        'חגי',          'Haggai',          2),
  ('neviim',  20, 'zechariah',     'זכריה',        'Zechariah',      14),
  ('neviim',  21, 'malachi',       'מלאכי',        'Malachi',         3),
  -- Ketuvim
  ('ketuvim',  1, 'psalms',        'תהילים',       'Psalms',        150),
  ('ketuvim',  2, 'proverbs',      'משלי',         'Proverbs',       31),
  ('ketuvim',  3, 'job',           'איוב',         'Job',            42),
  ('ketuvim',  4, 'song-of-songs', 'שיר השירים',   'Song of Songs',   8),
  ('ketuvim',  5, 'ruth',          'רות',          'Ruth',            4),
  ('ketuvim',  6, 'lamentations',  'איכה',         'Lamentations',    5),
  ('ketuvim',  7, 'ecclesiastes',  'קהלת',         'Ecclesiastes',   12),
  ('ketuvim',  8, 'esther',        'אסתר',         'Esther',         10),
  ('ketuvim',  9, 'daniel',        'דניאל',        'Daniel',         12),
  ('ketuvim', 10, 'ezra',          'עזרא',         'Ezra',           10),
  ('ketuvim', 11, 'nehemiah',      'נחמיה',        'Nehemiah',       13),
  ('ketuvim', 12, 'chronicles-1',  'דברי הימים א', 'I Chronicles',   29),
  ('ketuvim', 13, 'chronicles-2',  'דברי הימים ב', 'II Chronicles',  36);

-- Collection
insert into public.content_units (catalog_key, unit_type, title_he, position, sefaria_ref)
values ('tanakh', 'collection', 'תנ״ך', 1, 'Tanakh')
on conflict (catalog_key) do nothing;

-- Sections
insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position, sefaria_ref)
select 'tanakh.' || s.key,
       (select id from public.content_units where catalog_key = 'tanakh'),
       'section', s.title_he, s.position, s.sefaria_ref
from (values
  ('torah',   'תורה',    1, 'Torah'),
  ('neviim',  'נביאים',  2, 'Prophets'),
  ('ketuvim', 'כתובים',  3, 'Writings')
) as s(key, title_he, position, sefaria_ref)
order by s.position
on conflict (catalog_key) do nothing;

-- Books
insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position, sefaria_ref)
select 'tanakh.' || b.slug,
       p.id,
       'book', b.name_he, b.position, b.sefaria_name
from tanakh_books b
join public.content_units p on p.catalog_key = 'tanakh.' || b.section
order by p.position, b.position
on conflict (catalog_key) do nothing;

-- Chapters, with Hebrew-numeral labels (א׳, ט״ו, קי״ט, ק״נ).
insert into public.content_units
  (catalog_key, parent_id, unit_type, title_he, label_he, number, position, sefaria_ref)
select 'tanakh.' || b.slug || '.' || n,
       p.id,
       'chapter',
       b.name_he || ' ' || l.label,
       l.label,
       n,
       n,
       b.sefaria_name || ' ' || n
from tanakh_books b
join public.content_units p on p.catalog_key = 'tanakh.' || b.slug
cross join lateral generate_series(1, b.chapter_count) as n
cross join lateral (
  -- Letters for 1..199: hundreds, tens, units; 15/16 are written ט״ו / ט״ז.
  select case when n >= 100 then 'ק' else '' end
         || case when n % 100 in (15, 16) then 'ט' || case n % 10 when 5 then 'ו' else 'ז' end
                 else case when (n % 100) / 10 > 0 then substr('יכלמנסעפצ', (n % 100) / 10, 1) else '' end
                   || case when n % 10 > 0 then substr('אבגדהוזחט', n % 10, 1) else '' end
            end as letters
) h
cross join lateral (
  select case when length(h.letters) = 1 then h.letters || '׳'
              else left(h.letters, -1) || '״' || right(h.letters, 1)
         end as label
) l
order by p.sort_path, n
on conflict (catalog_key) do nothing;

drop table pg_temp.tanakh_books;
