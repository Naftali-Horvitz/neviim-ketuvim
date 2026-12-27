/**
 * Tanakh catalog seed (supabase/seeds/10_tanakh.sql) and its verification
 * (supabase/tests/verify_content_units.sql), on PGlite.
 */
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, readSql, runSeeds } from './helpers/testDb.ts';

type Chapter = { catalog_key: string; title_he: string; label_he: string; sefaria_ref: string };

/** The product specification, used only to verify the seed (the app reads the database). */
const EXPECTED_BOOKS: [section: string, title: string, chapters: number][] = [
  ['torah', 'בראשית', 50],
  ['torah', 'שמות', 40],
  ['torah', 'ויקרא', 27],
  ['torah', 'במדבר', 36],
  ['torah', 'דברים', 34],
  ['neviim', 'יהושע', 24],
  ['neviim', 'שופטים', 21],
  ['neviim', 'שמואל א', 31],
  ['neviim', 'שמואל ב', 24],
  ['neviim', 'מלכים א', 22],
  ['neviim', 'מלכים ב', 25],
  ['neviim', 'ישעיהו', 66],
  ['neviim', 'ירמיהו', 52],
  ['neviim', 'יחזקאל', 48],
  ['neviim', 'הושע', 14],
  ['neviim', 'יואל', 4],
  ['neviim', 'עמוס', 9],
  ['neviim', 'עובדיה', 1],
  ['neviim', 'יונה', 4],
  ['neviim', 'מיכה', 7],
  ['neviim', 'נחום', 3],
  ['neviim', 'חבקוק', 3],
  ['neviim', 'צפניה', 3],
  ['neviim', 'חגי', 2],
  ['neviim', 'זכריה', 14],
  ['neviim', 'מלאכי', 3],
  ['ketuvim', 'תהילים', 150],
  ['ketuvim', 'משלי', 31],
  ['ketuvim', 'איוב', 42],
  ['ketuvim', 'שיר השירים', 8],
  ['ketuvim', 'רות', 4],
  ['ketuvim', 'איכה', 5],
  ['ketuvim', 'קהלת', 12],
  ['ketuvim', 'אסתר', 10],
  ['ketuvim', 'דניאל', 12],
  ['ketuvim', 'עזרא', 10],
  ['ketuvim', 'נחמיה', 13],
  ['ketuvim', 'דברי הימים א', 29],
  ['ketuvim', 'דברי הימים ב', 36],
];

let pg: PGlite;

/** Tanakh chapters in full tree order, with their 1-based sequence. */
const chapterAt = async (sequence: number) =>
  (
    await pg.query<Chapter>(
      `select catalog_key, title_he, label_he, sefaria_ref from public.content_units
       where root_id = (select id from public.content_units where catalog_key = 'tanakh') and is_leaf
       order by sort_path offset $1 limit 1`,
      [sequence - 1],
    )
  ).rows[0];

const chapter = async (key: string) =>
  (
    await pg.query<Chapter>(
      'select catalog_key, title_he, label_he, sefaria_ref from public.content_units where catalog_key = $1',
      [key],
    )
  ).rows[0];

const verify = async () =>
  (
    await pg.query<{ check_name: string; expected: string; actual: string; passed: boolean }>(
      readSql('tests', 'verify_content_units.sql'),
    )
  ).rows;

beforeAll(async () => {
  pg = (await createTestDatabase()).pg;
});

afterAll(async () => {
  await pg?.close();
});

describe('Tanakh catalog', () => {
  it('passes every verification check', async () => {
    const checks = await verify();
    expect(checks.length).toBeGreaterThan(10);
    expect(checks.filter((c) => !c.passed)).toEqual([]);
  });

  it("orders the 929 chapters Torah → Nevi'im → Ketuvim", async () => {
    expect((await chapterAt(1))?.catalog_key).toBe('tanakh.genesis.1');
    expect((await chapterAt(188))?.catalog_key).toBe('tanakh.joshua.1');
    expect((await chapterAt(568))?.catalog_key).toBe('tanakh.psalms.1');
    expect((await chapterAt(929))?.catalog_key).toBe('tanakh.chronicles-2.36');
    expect(await chapterAt(930)).toBeUndefined();
  });

  it('labels chapters with Hebrew numerals and Sefaria references', async () => {
    expect(await chapter('tanakh.genesis.1')).toEqual({
      catalog_key: 'tanakh.genesis.1',
      title_he: 'בראשית א׳',
      label_he: 'א׳',
      sefaria_ref: 'Genesis 1',
    });
    expect((await chapter('tanakh.psalms.15'))?.label_he).toBe('ט״ו');
    expect((await chapter('tanakh.psalms.16'))?.label_he).toBe('ט״ז');
    expect((await chapter('tanakh.psalms.20'))?.label_he).toBe('כ׳');
    expect((await chapter('tanakh.psalms.100'))?.label_he).toBe('ק׳');
    expect((await chapter('tanakh.psalms.115'))?.label_he).toBe('קט״ו');
    expect(await chapter('tanakh.psalms.119')).toMatchObject({
      label_he: 'קי״ט',
      sefaria_ref: 'Psalms 119',
    });
    expect((await chapter('tanakh.psalms.150'))?.label_he).toBe('ק״נ');
    expect((await chapter('tanakh.samuel-1.31'))?.sefaria_ref).toBe('I Samuel 31');
  });

  it('has the expected books, order and chapter counts', async () => {
    const { rows } = await pg.query<{ section: string; title: string; chapters: number }>(
      `select s.catalog_key as section, b.title_he as title, count(c.id)::int as chapters
       from public.content_units b
       join public.content_units s on s.id = b.parent_id
       join public.content_units c on c.parent_id = b.id
       where b.unit_type = 'book' and b.owner_id is null
         and b.root_id = (select id from public.content_units where catalog_key = 'tanakh')
       group by b.id, s.catalog_key order by b.sort_path`,
    );
    expect(rows.map((r) => [r.section.replace('tanakh.', ''), r.title, r.chapters])).toEqual(
      EXPECTED_BOOKS,
    );
  });

  it('is idempotent: seeding again changes nothing', async () => {
    const snapshot = async () =>
      (
        await pg.query<{ n: number; ids: string }>(
          `select count(*)::int as n, string_agg(id::text, ',' order by id) as ids
           from public.content_units`,
        )
      ).rows[0];
    const before = await snapshot();
    await runSeeds(pg);
    expect(await snapshot()).toEqual(before);
    expect((await verify()).every((c) => c.passed)).toBe(true);
  });
});
