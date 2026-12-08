/**
 * Tanakh catalog seed (supabase/seeds/10_tanakh.sql) and its verification
 * (supabase/tests/verify_content_units.sql), on PGlite.
 */
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, readSql, runSeeds } from './helpers/testDb.ts';

type Chapter = { catalog_key: string; title_he: string; label_he: string; sefaria_ref: string };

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

  it('keeps the legacy book slugs in the catalog keys', async () => {
    const { rows } = await pg.query<{ slug: string }>('select slug from public.books');
    const keys = (
      await pg.query<{ catalog_key: string }>(
        `select catalog_key from public.content_units where unit_type = 'book'`,
      )
    ).rows.map((r) => r.catalog_key);
    expect(rows).toHaveLength(34);
    for (const { slug } of rows) expect(keys).toContain(`tanakh.${slug}`);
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
