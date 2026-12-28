-- =====================================================================
-- Content tree verification (phase G1). Read-only — safe to run any time.
-- Run in the Supabase SQL Editor; every row should show passed = true.
-- Tree-integrity checks cover every unit; counts cover the Tanakh, the Mishnah and the Talmud Bavli.
-- =====================================================================

with
tanakh as (
  select u.*
  from public.content_units u
  where u.root_id = (select id from public.content_units where catalog_key = 'tanakh')
),
section_stats as (
  select s.catalog_key,
         count(distinct b.id) as books,
         count(c.id)          as chapters
  from tanakh s
  join tanakh b on b.parent_id = s.id and b.unit_type = 'book'
  join tanakh c on c.parent_id = b.id and c.unit_type = 'chapter'
  where s.unit_type = 'section'
  group by s.catalog_key
),
tanakh_stats as (
  select count(*) filter (where unit_type = 'section') as sections,
         count(*) filter (where unit_type = 'book')    as books,
         count(*) filter (where unit_type = 'chapter') as chapters,
         count(*) filter (where unit_type = 'chapter' and is_leaf) as chapter_leaves,
         count(*) filter (where is_leaf)               as leaves,
         count(*) filter (where unit_type = 'chapter' and (label_he is null or sefaria_ref is null)) as chapters_missing_refs
  from tanakh
),
first_last as (
  select (array_agg(catalog_key order by sort_path))[1]          as first_chapter,
         (array_agg(catalog_key order by sort_path desc))[1]     as last_chapter
  from tanakh where is_leaf
),
mishnah_stats as (
  select count(*) filter (where u.unit_type = 'order')    as orders,
         count(*) filter (where u.unit_type = 'tractate') as tractates,
         count(*) filter (where u.unit_type = 'chapter')  as chapters,
         count(*) filter (where u.unit_type = 'mishnah' and u.is_leaf) as mishnayot,
         count(*) filter (where u.is_leaf)                as leaves,
         (array_agg(u.catalog_key order by u.sort_path) filter (where u.is_leaf))[1]      as first_leaf,
         (array_agg(u.catalog_key order by u.sort_path desc) filter (where u.is_leaf))[1] as last_leaf
  from public.content_units u
  where u.root_id = (select id from public.content_units where catalog_key = 'mishnah')
),
bavli_stats as (
  select count(*) filter (where u.unit_type = 'order')    as orders,
         count(*) filter (where u.unit_type = 'tractate') as tractates,
         count(*) filter (where u.unit_type = 'daf')      as dafim,
         count(*) filter (where u.unit_type = 'amud' and u.is_leaf) as amudim,
         count(*) filter (where u.is_leaf)                as leaves,
         (array_agg(u.catalog_key order by u.sort_path) filter (where u.is_leaf))[1]      as first_leaf,
         (array_agg(u.catalog_key order by u.sort_path desc) filter (where u.is_leaf))[1] as last_leaf
  from public.content_units u
  where u.root_id = (select id from public.content_units where catalog_key = 'bavli')
),
sa_stats as (
  select count(*) filter (where u.unit_type = 'section') as parts,
         count(*) filter (where u.unit_type = 'siman')   as simanim,
         count(*) filter (where u.unit_type = 'seif' and u.is_leaf) as seifim,
         count(*) filter (where u.is_leaf)               as leaves,
         (select title_he from public.content_units where catalog_key = 'shulchan-arukh.orach-chayim.272') as oc272,
         (select label_he from public.content_units where catalog_key = 'shulchan-arukh.yoreh-deah.168') as yd168,
         (array_agg(u.catalog_key order by u.sort_path) filter (where u.is_leaf))[1]      as first_leaf,
         (array_agg(u.catalog_key order by u.sort_path desc) filter (where u.is_leaf))[1] as last_leaf
  from public.content_units u
  where u.root_id = (select id from public.content_units where catalog_key = 'shulchan-arukh')
),
mt_stats as (
  select count(*) filter (where u.unit_type = 'section') as sections,
         count(*) filter (where u.unit_type = 'book')    as books,
         count(*) filter (where u.unit_type = 'chapter') as chapters,
         count(*) filter (where u.unit_type = 'halacha') as halachot,
         count(*) filter (where u.unit_type = 'mitzvah') as mitzvot,
         count(*) filter (where u.is_leaf)               as leaves,
         (select title_he from public.content_units where catalog_key = 'mishneh-torah.positive-mitzvot.2') as pos2,
         (array_agg(u.catalog_key order by u.sort_path) filter (where u.is_leaf))[1]      as first_leaf,
         (array_agg(u.catalog_key order by u.sort_path desc) filter (where u.is_leaf))[1] as last_leaf
  from public.content_units u
  where u.root_id = (select id from public.content_units where catalog_key = 'mishneh-torah')
),
topic_stats as (
  -- Every siman of the Shulchan Aruch is in exactly one topic; a topic is a run of its unit's
  -- children, first to last.
  select (select count(*) from public.content_topics) as topics,
         (select count(*) from public.content_topics t
          join public.content_units f on f.id = t.first_unit_id
          join public.content_units l on l.id = t.last_unit_id
          where f.parent_id <> t.unit_id or l.parent_id <> t.unit_id or f.position > l.position) as bad,
         (select count(*) from public.content_units s
          where s.unit_type = 'siman'
            and s.root_id = (select id from public.content_units where catalog_key = 'shulchan-arukh')
            and (select count(*) from public.content_topics t
                 join public.content_units f on f.id = t.first_unit_id
                 join public.content_units l on l.id = t.last_unit_id
                 where t.unit_id = s.parent_id and s.position between f.position and l.position) <> 1)
           as uncovered,
         (select string_agg(t.title_he, ',') from public.content_topics t
          join public.content_units f on f.id = t.first_unit_id
          where f.catalog_key = 'shulchan-arukh.orach-chayim.242') as shabbat
),
tree_errors as (
  -- Every derived field must agree with the parent (whole table, not only Tanakh).
  select count(*) as n
  from public.content_units c
  left join public.content_units p on p.id = c.parent_id
  where (c.parent_id is null and (c.root_id <> c.id or c.depth <> 0 or c.sort_path <> array[c.position]))
     or (c.parent_id is not null and (p.id is null
         or c.root_id <> p.root_id
         or c.depth <> p.depth + 1
         or c.sort_path <> p.sort_path || c.position
         or c.owner_id is distinct from p.owner_id))
),
leaf_errors as (
  select count(*) as n
  from public.content_units u
  where u.is_leaf = exists (select 1 from public.content_units c where c.parent_id = u.id)
),
position_gaps as (
  -- Shared siblings are numbered 1..n without gaps (custom content may have gaps after deletes).
  select count(*) as n
  from (
    select position, row_number() over (partition by parent_id order by position) as expected
    from public.content_units where parent_id is not null and owner_id is null
  ) s
  where s.position <> s.expected
)
select check_name, expected, actual, expected = actual as passed
from (
  select 'tanakh sections'          as check_name, '3'   as expected, sections::text as actual from tanakh_stats
  union all select 'tanakh books',             '39',  books::text            from tanakh_stats
  union all select 'tanakh chapters',          '929', chapters::text         from tanakh_stats
  union all select 'tanakh leaves are chapters', '929', leaves::text         from tanakh_stats
  union all select 'tanakh chapter leaves',    '929', chapter_leaves::text   from tanakh_stats
  union all select 'chapters missing label/ref', '0', chapters_missing_refs::text from tanakh_stats
  union all select 'torah books/chapters',     '5/187',  coalesce((select books || '/' || chapters from section_stats where catalog_key = 'tanakh.torah'), '')
  union all select 'neviim books/chapters',    '21/380', coalesce((select books || '/' || chapters from section_stats where catalog_key = 'tanakh.neviim'), '')
  union all select 'ketuvim books/chapters',   '13/362', coalesce((select books || '/' || chapters from section_stats where catalog_key = 'tanakh.ketuvim'), '')
  union all select 'first chapter',            'tanakh.genesis.1',       coalesce(first_chapter, '') from first_last
  union all select 'last chapter',             'tanakh.chronicles-2.36', coalesce(last_chapter, '')  from first_last
  union all select 'mishnah orders/tractates', '6/63',   orders || '/' || tractates from mishnah_stats
  union all select 'mishnah chapters',         '525',    chapters::text  from mishnah_stats
  union all select 'mishnah leaves are mishnayot', '4192/4192', mishnayot || '/' || leaves from mishnah_stats
  union all select 'first mishnah',            'mishnah.berakhot.1.1', coalesce(first_leaf, '') from mishnah_stats
  union all select 'last mishnah',             'mishnah.oktzin.3.12',  coalesce(last_leaf, '')  from mishnah_stats
  union all select 'bavli orders/tractates',   '6/40',   orders || '/' || tractates from bavli_stats
  union all select 'bavli dafim (one Daf Yomi cycle)', '2711', dafim::text from bavli_stats
  union all select 'bavli leaves are amudim',  '5406/5406', amudim || '/' || leaves from bavli_stats
  union all select 'first amud',               'bavli.berakhot.2a', coalesce(first_leaf, '') from bavli_stats
  union all select 'last amud',                'bavli.niddah.73a',  coalesce(last_leaf, '')  from bavli_stats
  union all select 'shulchan arukh parts/simanim', '4/1704', parts || '/' || simanim from sa_stats
  union all select 'shulchan arukh leaves are se''ifim', '13397/13397', seifim || '/' || leaves from sa_stats
  union all select 'siman 272 avoids רע',      'אורח חיים ער״ב', coalesce(oc272, '') from sa_stats
  union all select 'yoreh deah 168-169 as one', 'קס״ח–קס״ט', coalesce(yd168, '') from sa_stats
  union all select 'first se''if',             'shulchan-arukh.orach-chayim.1.1', coalesce(first_leaf, '') from sa_stats
  union all select 'last se''if',              'shulchan-arukh.choshen-mishpat.427.10', coalesce(last_leaf, '') from sa_stats
  union all select 'mishneh torah sections/books/chapters', '15/88/1018', sections || '/' || books || '/' || chapters from mt_stats
  union all select 'mishneh torah halachot/mitzvot/leaves', '15142/613/15947', halachot || '/' || mitzvot || '/' || leaves from mt_stats
  union all select 'positive mitzvot, second part', 'מצוות עשה פ״ד–קס״ו', coalesce(pos2, '') from mt_stats
  union all select 'first leaf of the mishneh torah', 'mishneh-torah.transmission-of-the-oral-law.1.1', coalesce(first_leaf, '') from mt_stats
  union all select 'last halacha',             'mishneh-torah.kings-and-wars.12.5', coalesce(last_leaf, '') from mt_stats
  union all select 'shulchan arukh topics',   '132', topics::text from topic_stats
  union all select 'topics are runs of children', '0', bad::text from topic_stats
  union all select 'simanim not in exactly one topic', '0', uncovered::text from topic_stats
  union all select 'topic of orach chayim 242', 'הלכות שבת', coalesce(shabbat, '') from topic_stats
  union all select 'segment unit types',       'halacha,mishnah,mitzvah,paragraph,seif',
    coalesce((select string_agg(code, ',' order by code) from public.unit_types where is_segment), '')
  union all select 'tree field errors',        '0',   n::text from tree_errors
  union all select 'leaf flag errors',         '0',   n::text from leaf_errors
  union all select 'sibling position gaps',    '0',   n::text from position_gaps
) checks;
