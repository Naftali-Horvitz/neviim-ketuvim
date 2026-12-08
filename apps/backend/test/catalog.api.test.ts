/**
 * Legacy catalog API (books/chapters) end-to-end: real Express app over HTTP → real SQL → PostgreSQL (PGlite)
 * loaded with the real migrations and seed.
 */
import type { PGlite } from '@electric-sql/pglite';
import type { Book, CatalogStats, Chapter, ChapterWithBook } from '@learning-tracker/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase } from './helpers/testDb.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';

let pg: PGlite;
let server: TestServer;

beforeAll(async () => {
  const testDb = await createTestDatabase();
  pg = testDb.pg;
  server = await startTestServer({ db: testDb.db });
});

afterAll(async () => {
  await server?.close();
  await pg?.close();
});

async function getJson<T>(path: string): Promise<{ status: number; body: T }> {
  const res = await server.get(path);
  return { status: res.status, body: (await res.json()) as T };
}

const expectBadRequest = async (path: string, message: string) => {
  const { status, body } = await getJson(path);
  expect(status).toBe(400);
  expect(body).toEqual({ error: { code: 'BAD_REQUEST', message } });
};

const expectNotFound = async (path: string) => {
  const { status, body } = await getJson<{ error: { code: string } }>(path);
  expect(status).toBe(404);
  expect(body.error.code).toBe('NOT_FOUND');
};

describe('GET /api/books', () => {
  it('returns all 34 books in traditional order', async () => {
    const { status, body } = await getJson<{ data: Book[] }>('/api/books');
    expect(status).toBe(200);
    expect(body.data).toHaveLength(34);
    expect(body.data.map((b) => b.orderIndex)).toEqual(Array.from({ length: 34 }, (_, i) => i + 1));
    expect(body.data[0]).toEqual({
      id: 1,
      slug: 'joshua',
      nameHe: 'יהושע',
      section: 'neviim',
      orderIndex: 1,
      chapterCount: 24,
    });
    expect(body.data[20]?.slug).toBe('malachi');
    expect(body.data[21]?.slug).toBe('psalms');
    expect(body.data.at(-1)?.slug).toBe('chronicles-2');
  });

  it('lists 21 Neviim then 13 Ketuvim, totalling 742 chapters', async () => {
    const { body } = await getJson<{ data: Book[] }>('/api/books');
    expect(body.data.slice(0, 21).every((b) => b.section === 'neviim')).toBe(true);
    expect(body.data.slice(21).every((b) => b.section === 'ketuvim')).toBe(true);
    expect(body.data.reduce((sum, b) => sum + b.chapterCount, 0)).toBe(742);
  });
});

describe('GET /api/books/:bookId/chapters', () => {
  it('returns the chapters of a book in order', async () => {
    const { status, body } = await getJson<{ data: Chapter[] }>('/api/books/1/chapters');
    expect(status).toBe(200);
    expect(body.data).toHaveLength(24);
    expect(body.data[0]).toEqual({ id: 1001, bookId: 1, chapterNumber: 1, globalSequence: 1 });
    expect(body.data.map((c) => c.chapterNumber)).toEqual(
      Array.from({ length: 24 }, (_, i) => i + 1),
    );
  });

  it('returns 150 chapters for Psalms and 1 for Obadiah', async () => {
    expect((await getJson<{ data: Chapter[] }>('/api/books/22/chapters')).body.data).toHaveLength(
      150,
    );
    expect((await getJson<{ data: Chapter[] }>('/api/books/13/chapters')).body.data).toHaveLength(
      1,
    );
  });

  it('returns 404 for a book that does not exist', async () => {
    await expectNotFound('/api/books/35/chapters');
    await expectNotFound('/api/books/999999/chapters');
  });

  it.each(['abc', '0', '-1', '1.5', '01', '1e3', '%20', '2147483648', '99999999999'])(
    'returns 400 for invalid book id "%s"',
    async (id) => {
      await expectBadRequest(`/api/books/${id}/chapters`, 'bookId must be a positive integer');
    },
  );
});

describe('GET /api/chapters/:sequence', () => {
  it('returns the first chapter (sequence 1) with its book', async () => {
    const { status, body } = await getJson<{ data: ChapterWithBook }>('/api/chapters/1');
    expect(status).toBe(200);
    expect(body.data).toMatchObject({ id: 1001, bookId: 1, chapterNumber: 1, globalSequence: 1 });
    expect(body.data.book).toMatchObject({ slug: 'joshua', nameHe: 'יהושע', section: 'neviim' });
  });

  it('returns the last chapter (sequence 742): Chronicles II chapter 36', async () => {
    const { body } = await getJson<{ data: ChapterWithBook }>('/api/chapters/742');
    expect(body.data).toMatchObject({ id: 34036, chapterNumber: 36, globalSequence: 742 });
    expect(body.data.book.slug).toBe('chronicles-2');
  });

  it('crosses book boundaries correctly (24 → Joshua 24, 25 → Judges 1)', async () => {
    const last = await getJson<{ data: ChapterWithBook }>('/api/chapters/24');
    const next = await getJson<{ data: ChapterWithBook }>('/api/chapters/25');
    expect(last.body.data).toMatchObject({ bookId: 1, chapterNumber: 24 });
    expect(next.body.data).toMatchObject({ bookId: 2, chapterNumber: 1 });
  });

  it('returns 404 past the last chapter', async () => {
    await expectNotFound('/api/chapters/743');
    await expectNotFound('/api/chapters/100000');
  });

  it.each(['0', '-1', 'abc', '1.5', '007', ' 1', '2147483648'])(
    'returns 400 for invalid sequence "%s"',
    async (seq) => {
      await expectBadRequest(
        `/api/chapters/${encodeURIComponent(seq)}`,
        'sequence must be a positive integer',
      );
    },
  );
});

describe('GET /api/catalog/stats', () => {
  it('returns the legacy catalog totals from the database', async () => {
    const { status, body } = await getJson<{ data: CatalogStats }>('/api/catalog/stats');
    expect(status).toBe(200);
    expect(body.data).toMatchObject({
      totalBooks: 34,
      neviimBooks: 21,
      ketuvimBooks: 13,
      totalChapters: 742,
    });
  });
});
