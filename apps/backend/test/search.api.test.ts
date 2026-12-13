/**
 * GET /api/catalog/search: public search of the shared catalog by title.
 */
import type { PGlite } from '@electric-sql/pglite';
import type { ContentUnitWithAncestors } from '@learning-tracker/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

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

async function search(q: string | null) {
  const res = await server.get(
    `/api/catalog/search${q === null ? '' : `?q=${encodeURIComponent(q)}`}`,
  );
  const body = (await res.json()) as {
    data?: ContentUnitWithAncestors[];
    error?: { code: string };
  };
  return { status: res.status, body };
}

describe('GET /api/catalog/search', () => {
  it('finds a book by name, with its ancestors, without listing its chapters', async () => {
    const { status, body } = await search('תהילים');
    expect(status).toBe(200);
    expect(body.data!.map((u) => u.catalogKey)).toEqual(['tanakh.psalms']);
    expect(body.data![0]).toMatchObject({ unitType: 'book', leafCount: 150, isLeaf: false });
    expect(body.data![0]!.ancestors.map((a) => a.titleHe)).toEqual(['תנ״ך', 'כתובים']);
  });

  it('returns sections before books, in catalog order', async () => {
    expect((await search('שמואל')).body.data!.map((u) => u.titleHe)).toEqual([
      'שמואל א',
      'שמואל ב',
    ]);
    expect((await search('  נביאים ')).body.data!.map((u) => u.unitType)).toEqual(['section']);
  });

  it('returns at most 20 results', async () => {
    expect((await search('א')).body.data!.length).toBeLessThanOrEqual(20);
  });

  it('matches wildcards literally', async () => {
    expect((await search('%')).body.data).toEqual([]);
    expect((await search('_')).body.data).toEqual([]);
  });

  it.each([null, '', '   ', 'א'.repeat(51)])('rejects q = %j (400)', async (q) => {
    const { status, body } = await search(q);
    expect(status).toBe(400);
    expect(body.error!.code).toBe('BAD_REQUEST');
  });
});
