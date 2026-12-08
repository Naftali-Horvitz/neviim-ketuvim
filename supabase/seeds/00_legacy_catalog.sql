-- =====================================================================
-- LEGACY catalog seed (books/chapters tables, removed in G10): 34 books (21 Nevi'im + 13 Ketuvim), 742 chapters.
--
-- Deterministic and idempotent: safe to run more than once.
--   books.id              = order_index (1..34)
--   chapters.id           = book_id * 1000 + chapter_number
--   chapters.global_sequence = continuous 1..742 in book order
-- =====================================================================

insert into public.books (id, slug, name_he, section, order_index, chapter_count) values
  -- Nevi'im
  ( 1, 'joshua',        'יהושע',         'neviim',   1,  24),
  ( 2, 'judges',        'שופטים',        'neviim',   2,  21),
  ( 3, 'samuel-1',      'שמואל א',       'neviim',   3,  31),
  ( 4, 'samuel-2',      'שמואל ב',       'neviim',   4,  24),
  ( 5, 'kings-1',       'מלכים א',       'neviim',   5,  22),
  ( 6, 'kings-2',       'מלכים ב',       'neviim',   6,  25),
  ( 7, 'isaiah',        'ישעיהו',        'neviim',   7,  66),
  ( 8, 'jeremiah',      'ירמיהו',        'neviim',   8,  52),
  ( 9, 'ezekiel',       'יחזקאל',        'neviim',   9,  48),
  (10, 'hosea',         'הושע',          'neviim',  10,  14),
  (11, 'joel',          'יואל',          'neviim',  11,   4),
  (12, 'amos',          'עמוס',          'neviim',  12,   9),
  (13, 'obadiah',       'עובדיה',        'neviim',  13,   1),
  (14, 'jonah',         'יונה',          'neviim',  14,   4),
  (15, 'micah',         'מיכה',          'neviim',  15,   7),
  (16, 'nahum',         'נחום',          'neviim',  16,   3),
  (17, 'habakkuk',      'חבקוק',         'neviim',  17,   3),
  (18, 'zephaniah',     'צפניה',         'neviim',  18,   3),
  (19, 'haggai',        'חגי',           'neviim',  19,   2),
  (20, 'zechariah',     'זכריה',         'neviim',  20,  14),
  (21, 'malachi',       'מלאכי',         'neviim',  21,   3),
  -- Ketuvim
  (22, 'psalms',        'תהילים',        'ketuvim', 22, 150),
  (23, 'proverbs',      'משלי',          'ketuvim', 23,  31),
  (24, 'job',           'איוב',          'ketuvim', 24,  42),
  (25, 'song-of-songs', 'שיר השירים',    'ketuvim', 25,   8),
  (26, 'ruth',          'רות',           'ketuvim', 26,   4),
  (27, 'lamentations',  'איכה',          'ketuvim', 27,   5),
  (28, 'ecclesiastes',  'קהלת',          'ketuvim', 28,  12),
  (29, 'esther',        'אסתר',          'ketuvim', 29,  10),
  (30, 'daniel',        'דניאל',         'ketuvim', 30,  12),
  (31, 'ezra',          'עזרא',          'ketuvim', 31,  10),
  (32, 'nehemiah',      'נחמיה',         'ketuvim', 32,  13),
  (33, 'chronicles-1',  'דברי הימים א',  'ketuvim', 33,  29),
  (34, 'chronicles-2',  'דברי הימים ב',  'ketuvim', 34,  36)
on conflict (id) do nothing;

-- Chapters are derived from books.chapter_count so the two can never drift.
insert into public.chapters (id, book_id, chapter_number, global_sequence)
select
  b.id * 1000 + n.chapter_number,
  b.id,
  n.chapter_number,
  b.chapters_before + n.chapter_number
from (
  select
    id,
    chapter_count,
    coalesce(
      sum(chapter_count) over (order by order_index rows between unbounded preceding and 1 preceding),
      0
    )::integer as chapters_before
  from public.books
) b
cross join lateral generate_series(1, b.chapter_count) as n(chapter_number)
order by b.id, n.chapter_number
on conflict (id) do nothing;
