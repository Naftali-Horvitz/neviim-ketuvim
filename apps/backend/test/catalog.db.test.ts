/**
 * Database tests: apply the real migration + seed to an in-memory PostgreSQL
 * (PGlite) and verify the catalog, constraints and RLS.
 *
 * The expected list below is the product specification, used only to verify
 * the seed. It is test data — the app itself reads the catalog from the DB.
 */
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCatalogRepository } from '../src/repositories/catalogRepository.ts';
import { validateCatalog } from '../src/services/validateCatalog.ts';
import type { Db } from '../src/types/db.ts';
import { createTestDatabase, readSql } from './helpers/testDb.ts';

type BookRow = {
  id: number;
  slug: string;
  name_he: string;
  section: string;
  order_index: number;
  chapter_count: number;
};
type ChapterRow = { id: number; book_id: number; chapter_number: number; global_sequence: number };

const EXPECTED: [section: 'neviim' | 'ketuvim', nameHe: string, chapters: number][] = [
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

let db: PGlite;
let appDb: Db;

/** Runs `fn` as an API role (anon / authenticated), like requests through Supabase. */
async function asRole<T>(role: 'anon' | 'authenticated', fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
  }
}

beforeAll(async () => {
  const testDb = await createTestDatabase();
  db = testDb.pg;
  appDb = testDb.db;
});

afterAll(async () => {
  await db?.close();
});

const books = async () =>
  (await db.query<BookRow>('select * from public.books order by order_index')).rows;
const chapters = async () =>
  (await db.query<ChapterRow>('select * from public.chapters order by global_sequence')).rows;

describe('catalog seed', () => {
  it('has 34 books: 21 Neviim + 13 Ketuvim', async () => {
    const rows = await books();
    expect(rows).toHaveLength(34);
    expect(rows.filter((b) => b.section === 'neviim')).toHaveLength(21);
    expect(rows.filter((b) => b.section === 'ketuvim')).toHaveLength(13);
  });

  it('has the expected books, order and chapter counts', async () => {
    const rows = await books();
    expect(rows.map((b) => [b.section, b.name_he, b.chapter_count])).toEqual(EXPECTED);
    expect(rows.map((b) => b.order_index)).toEqual(EXPECTED.map((_, i) => i + 1));
  });

  it('has 742 chapters with continuous global sequence 1..742', async () => {
    const rows = await chapters();
    expect(rows).toHaveLength(742);
    expect(rows.map((c) => c.global_sequence)).toEqual(
      Array.from({ length: 742 }, (_, i) => i + 1),
    );
  });

  it('has the right number of chapters for every book', async () => {
    const { rows } = await db.query<{ name_he: string; n: number }>(`
      select b.name_he, count(c.id)::int as n
      from public.books b left join public.chapters c on c.book_id = b.id
      group by b.id order by b.order_index`);
    expect(rows.map((r) => [r.name_he, r.n])).toEqual(EXPECTED.map(([, name, n]) => [name, n]));
  });

  it('uses deterministic IDs', async () => {
    const bookRows = await books();
    expect(bookRows.map((b) => b.id)).toEqual(bookRows.map((b) => b.order_index));
    const chapterRows = await chapters();
    expect(chapterRows.every((c) => c.id === c.book_id * 1000 + c.chapter_number)).toBe(true);
    expect(chapterRows[0]).toMatchObject({ id: 1001, global_sequence: 1 }); // יהושע א
    expect(chapterRows.at(-1)).toMatchObject({ id: 34036, global_sequence: 742 }); // דה״ב לו
  });

  it('has unique slugs', async () => {
    const rows = await books();
    expect(new Set(rows.map((b) => b.slug)).size).toBe(34);
  });

  it('passes the app-level catalog validation', async () => {
    const repo = createCatalogRepository(appDb);
    expect(validateCatalog(await repo.findAllBooks(), await repo.findAllChapters())).toEqual([]);
  });

  it('passes every check in verify_catalog.sql', async () => {
    const { rows } = await db.query<{ check_name: string; passed: boolean }>(
      readSql('tests', 'verify_catalog.sql'),
    );
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.filter((r) => !r.passed)).toEqual([]);
  });

  it('is idempotent (seed can run twice)', async () => {
    await db.exec(readSql('seed.sql'));
    expect(await books()).toHaveLength(34);
    expect(await chapters()).toHaveLength(742);
  });
});

describe('constraints', () => {
  const rejects = (sql: string) => expect(db.exec(sql)).rejects.toThrow();

  it('rejects invalid books', async () => {
    await rejects(`insert into books values (99,'joshua','x','neviim',99,1)`); // dup slug
    await rejects(`insert into books values (99,'new-book','x','torah',99,1)`); // bad section
    await rejects(`insert into books values (99,'new-book','x','neviim',1,1)`); // dup order
    await rejects(`insert into books values (99,'new-book','x','neviim',99,0)`); // bad count
    await rejects(`insert into books values (99,'Bad Slug','x','neviim',99,1)`); // slug format
  });

  it('rejects invalid chapters', async () => {
    await rejects(`insert into chapters values (99001, 99, 1, 9001)`); // missing book (FK)
    await rejects(`insert into chapters values (1999, 1, 1, 9001)`); // dup (book, chapter) + id rule
    await rejects(`insert into chapters values (1025, 1, 25, 1)`); // dup global_sequence
    await rejects(`insert into chapters values (1000, 1, 0, 9001)`); // chapter_number <= 0
    await rejects(`insert into chapters values (5, 1, 25, 9001)`); // non-deterministic id
  });

  it('prevents deleting a book that has chapters', async () => {
    await rejects(`delete from books where id = 1`);
  });
});

describe('row level security', () => {
  it('is enabled on both tables', async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relname in ('books','chapters') order by relname`,
    );
    expect(rows).toEqual([
      { relname: 'books', relrowsecurity: true },
      { relname: 'chapters', relrowsecurity: true },
    ]);
  });

  for (const role of ['anon', 'authenticated'] as const) {
    it(`${role} can read the catalog`, async () => {
      const counts = await asRole(role, async () => ({
        books: (await db.query('select id from public.books')).rows.length,
        chapters: (await db.query('select id from public.chapters')).rows.length,
      }));
      expect(counts).toEqual({ books: 34, chapters: 742 });
    });

    it(`${role} cannot insert, update, delete or truncate`, async () => {
      await asRole(role, async () => {
        await expect(
          db.exec(`insert into books values (99,'x','x','neviim',99,1)`),
        ).rejects.toThrow(/permission denied/);
        await expect(db.exec(`update books set name_he = 'x' where id = 1`)).rejects.toThrow(
          /permission denied/,
        );
        await expect(db.exec(`delete from chapters where id = 1001`)).rejects.toThrow(
          /permission denied/,
        );
        await expect(db.exec(`truncate chapters`)).rejects.toThrow(/permission denied/);
      });
      expect(await books()).toHaveLength(34);
      expect(await chapters()).toHaveLength(742);
    });
  }
});
