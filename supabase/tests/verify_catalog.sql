-- =====================================================================
-- Catalog verification. Read-only — safe to run any time.
-- Run in the Supabase SQL Editor; every row should show passed = true.
-- =====================================================================

with
book_stats as (
  select
    count(*)                                        as total,
    count(*) filter (where section = 'neviim')      as neviim,
    count(*) filter (where section = 'ketuvim')     as ketuvim,
    count(distinct slug)                            as distinct_slugs,
    coalesce(sum(chapter_count), 0)                 as declared_chapters,
    min(order_index)                                as min_order,
    max(order_index)                                as max_order
  from public.books
),
chapter_stats as (
  select
    count(*)                         as total,
    count(distinct global_sequence)  as distinct_sequences,
    min(global_sequence)             as min_seq,
    max(global_sequence)             as max_seq
  from public.chapters
),
count_mismatches as (
  select count(*) as n
  from public.books b
  left join (select book_id, count(*) as cnt, max(chapter_number) as max_num
             from public.chapters group by book_id) c on c.book_id = b.id
  where coalesce(c.cnt, 0) <> b.chapter_count or coalesce(c.max_num, 0) <> b.chapter_count
),
orphan_chapters as (
  select count(*) as n
  from public.chapters c
  left join public.books b on b.id = c.book_id
  where b.id is null
),
order_violations as (
  -- global_sequence must follow (book order, chapter number) with no gaps.
  select count(*) as n
  from (
    select global_sequence,
           row_number() over (order by b.order_index, c.chapter_number) as expected
    from public.chapters c
    join public.books b on b.id = c.book_id
  ) s
  where s.global_sequence <> s.expected
),
section_order_violations as (
  -- every Nevi'im book must come before every Ketuvim book.
  select count(*) as n
  from public.books n, public.books k
  where n.section = 'neviim' and k.section = 'ketuvim' and n.order_index > k.order_index
)
select check_name, expected, actual, expected = actual as passed
from (
  select 'books total'                as check_name, '34'    as expected, total::text            as actual from book_stats
  union all select 'neviim books',               '21',    neviim::text            from book_stats
  union all select 'ketuvim books',              '13',    ketuvim::text           from book_stats
  union all select 'unique slugs',               '34',    distinct_slugs::text    from book_stats
  union all select 'order_index range',          '1..34', min_order || '..' || max_order from book_stats
  union all select 'declared chapters',          '742',   declared_chapters::text from book_stats
  union all select 'chapters total',             '742',   total::text             from chapter_stats
  union all select 'unique global sequences',    '742',   distinct_sequences::text from chapter_stats
  union all select 'global sequence range',      '1..742', min_seq || '..' || max_seq from chapter_stats
  union all select 'books with wrong chapter count', '0', n::text from count_mismatches
  union all select 'orphan chapters',            '0',     n::text from orphan_chapters
  union all select 'global sequence order errors', '0',   n::text from order_violations
  union all select 'section order errors',       '0',     n::text from section_order_violations
) checks;
