/**
 * Generic catalog API end-to-end: real Express app over HTTP → real SQL → PostgreSQL (PGlite)
 * with the real migrations and seeds (Tanakh content tree).
 */
import type { PGlite } from '@electric-sql/pglite';
import type { CatalogStats, ContentUnit, ContentUnitWithAncestors } from '@learning-tracker/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

let pg: PGlite;
let server: TestServer;
let ownedRootId: number;

/** Database id of a shared unit. */
const idOf = async (catalogKey: string) =>
  (
    await pg.query<{ id: number }>(
      'select id::int as id from public.content_units where catalog_key = $1',
      [catalogKey],
    )
  ).rows[0]!.id;

async function getJson<T>(path: string): Promise<{ status: number; body: T }> {
  const res = await server.get(path);
  return { status: res.status, body: (await res.json()) as T };
}

const getData = async <T>(path: string): Promise<T> => {
  const { status, body } = await getJson<{ data: T }>(path);
  expect(status).toBe(200);
  return body.data;
};

const expectError = async (path: string, status: number, code: string) => {
  const res = await getJson<{ error: { code: string } }>(path);
  expect(res.status).toBe(status);
  expect(res.body.error.code).toBe(code);
};

beforeAll(async () => {
  const testDb = await createTestDatabase();
  pg = testDb.pg;
  // Private custom content: must never be visible through the public catalog.
  await pg.exec(`insert into auth.users (id) values ('${USER}')`);
  const { rows } = await pg.query<{ id: number }>(
    `insert into public.content_units (owner_id, unit_type, title_he, position)
     values ('${USER}', 'book', 'ספר פרטי', 1) returning id::int as id`,
  );
  ownedRootId = rows[0]!.id;
  await pg.query(
    `insert into public.content_units (owner_id, parent_id, unit_type, title_he, position)
     values ('${USER}', $1, 'chapter', 'פרק פרטי', 1)`,
    [ownedRootId],
  );
  server = await startTestServer({ db: testDb.db });
});

afterAll(async () => {
  await server?.close();
  await pg?.close();
});

describe('GET /api/catalog/collections', () => {
  it('returns the shared collections only', async () => {
    const collections = await getData<ContentUnit[]>('/api/catalog/collections');
    expect(collections).toEqual([
      {
        id: await idOf('tanakh'),
        catalogKey: 'tanakh',
        parentId: null,
        rootId: await idOf('tanakh'),
        unitType: 'collection',
        titleHe: 'תנ״ך',
        labelHe: null,
        number: null,
        position: 1,
        depth: 0,
        isLeaf: false,
        leafCount: 929,
        leafType: 'chapter',
        sefariaRef: 'Tanakh',
        readable: true,
      },
      {
        id: await idOf('mishnah'),
        catalogKey: 'mishnah',
        parentId: null,
        rootId: await idOf('mishnah'),
        unitType: 'collection',
        titleHe: 'משנה',
        labelHe: null,
        number: null,
        position: 2,
        depth: 0,
        isLeaf: false,
        leafCount: 4192,
        leafType: 'mishnah',
        sefariaRef: 'Mishnah',
        readable: true,
      },
      {
        id: await idOf('bavli'),
        catalogKey: 'bavli',
        parentId: null,
        rootId: await idOf('bavli'),
        unitType: 'collection',
        titleHe: 'תלמוד בבלי',
        labelHe: null,
        number: null,
        position: 3,
        depth: 0,
        isLeaf: false,
        leafCount: 2711,
        leafType: 'daf',
        sefariaRef: 'Bavli',
        readable: true,
      },
      {
        id: await idOf('shulchan-arukh'),
        catalogKey: 'shulchan-arukh',
        parentId: null,
        rootId: await idOf('shulchan-arukh'),
        unitType: 'collection',
        titleHe: 'שולחן ערוך',
        labelHe: null,
        number: null,
        position: 4,
        depth: 0,
        isLeaf: false,
        leafCount: 13397,
        leafType: 'seif',
        sefariaRef: 'Shulchan Arukh',
        readable: true,
      },
      {
        id: await idOf('mishneh-torah'),
        catalogKey: 'mishneh-torah',
        parentId: null,
        rootId: await idOf('mishneh-torah'),
        unitType: 'collection',
        titleHe: 'משנה תורה',
        labelHe: null,
        number: null,
        position: 5,
        depth: 0,
        isLeaf: false,
        leafCount: 1018,
        leafType: 'chapter',
        sefariaRef: 'Mishneh Torah',
        readable: true,
      },
    ]);
  });
});

describe('GET /api/catalog/units/:unitId', () => {
  it('returns a chapter with its breadcrumbs', async () => {
    const unit = await getData<ContentUnitWithAncestors>(
      `/api/catalog/units/${await idOf('tanakh.psalms.119')}`,
    );
    expect(unit).toMatchObject({
      catalogKey: 'tanakh.psalms.119',
      parentId: await idOf('tanakh.psalms'),
      unitType: 'chapter',
      titleHe: 'תהילים קי״ט',
      labelHe: 'קי״ט',
      number: 119,
      position: 119,
      depth: 3,
      isLeaf: true,
      leafCount: 1,
      sefariaRef: 'Psalms 119',
    });
    expect(unit.ancestors).toEqual([
      { id: await idOf('tanakh'), catalogKey: 'tanakh', unitType: 'collection', titleHe: 'תנ״ך' },
      {
        id: await idOf('tanakh.ketuvim'),
        catalogKey: 'tanakh.ketuvim',
        unitType: 'section',
        titleHe: 'כתובים',
      },
      {
        id: await idOf('tanakh.psalms'),
        catalogKey: 'tanakh.psalms',
        unitType: 'book',
        titleHe: 'תהילים',
      },
    ]);
  });

  it('returns a collection with no ancestors', async () => {
    const unit = await getData<ContentUnitWithAncestors>(
      `/api/catalog/units/${await idOf('tanakh')}`,
    );
    expect(unit.ancestors).toEqual([]);
    expect(unit.leafCount).toBe(929);
  });

  it('counts the leaves of a book and of a section', async () => {
    const genesis = await getData<ContentUnit>(
      `/api/catalog/units/${await idOf('tanakh.genesis')}`,
    );
    expect(genesis).toMatchObject({ unitType: 'book', isLeaf: false, leafCount: 50 });
    const neviim = await getData<ContentUnit>(`/api/catalog/units/${await idOf('tanakh.neviim')}`);
    expect(neviim.leafCount).toBe(380);
  });

  it('returns 404 for a unit that does not exist or is private', async () => {
    await expectError('/api/catalog/units/999999', 404, 'NOT_FOUND');
    await expectError(`/api/catalog/units/${ownedRootId}`, 404, 'NOT_FOUND');
  });

  it('returns 400 for an invalid id', async () => {
    for (const id of ['0', '-1', '1.5', 'abc', '012', '99999999999']) {
      await expectError(`/api/catalog/units/${id}`, 400, 'BAD_REQUEST');
    }
  });
});

describe('GET /api/catalog/units/:unitId/children', () => {
  it('returns the sections of Tanakh in order', async () => {
    const children = await getData<ContentUnit[]>(
      `/api/catalog/units/${await idOf('tanakh')}/children`,
    );
    expect(children.map((c) => [c.catalogKey, c.titleHe, c.leafCount])).toEqual([
      ['tanakh.torah', 'תורה', 187],
      ['tanakh.neviim', 'נביאים', 380],
      ['tanakh.ketuvim', 'כתובים', 362],
    ]);
  });

  it('returns the books of a section in order', async () => {
    const books = await getData<ContentUnit[]>(
      `/api/catalog/units/${await idOf('tanakh.torah')}/children`,
    );
    expect(books.map((b) => b.catalogKey)).toEqual([
      'tanakh.genesis',
      'tanakh.exodus',
      'tanakh.leviticus',
      'tanakh.numbers',
      'tanakh.deuteronomy',
    ]);
    expect(books.map((b) => b.leafCount)).toEqual([50, 40, 27, 36, 34]);
  });

  it('returns the chapters of a book in order', async () => {
    const chapters = await getData<ContentUnit[]>(
      `/api/catalog/units/${await idOf('tanakh.psalms')}/children`,
    );
    expect(chapters).toHaveLength(150);
    expect(chapters.map((c) => c.number)).toEqual(Array.from({ length: 150 }, (_, i) => i + 1));
    expect(chapters.every((c) => c.isLeaf && c.leafCount === 1)).toBe(true);
    expect(chapters[14]?.labelHe).toBe('ט״ו');
  });

  it('returns an empty list for a leaf', async () => {
    expect(
      await getData<ContentUnit[]>(`/api/catalog/units/${await idOf('tanakh.genesis.1')}/children`),
    ).toEqual([]);
  });

  it('returns 404 for a missing or private unit and 400 for an invalid id', async () => {
    await expectError('/api/catalog/units/999999/children', 404, 'NOT_FOUND');
    await expectError(`/api/catalog/units/${ownedRootId}/children`, 404, 'NOT_FOUND');
    await expectError('/api/catalog/units/abc/children', 400, 'BAD_REQUEST');
  });
});

describe('GET /api/catalog/stats', () => {
  it('returns statistics per shared collection', async () => {
    const stats = await getData<CatalogStats>('/api/catalog/stats');
    expect(stats).toEqual({
      collections: [
        {
          id: await idOf('tanakh'),
          catalogKey: 'tanakh',
          titleHe: 'תנ״ך',
          unitCount: 1 + 3 + 39 + 929,
          leafCount: 929,
          unitTypeCounts: { book: 39, chapter: 929, collection: 1, section: 3 },
        },
        {
          id: await idOf('mishnah'),
          catalogKey: 'mishnah',
          titleHe: 'משנה',
          unitCount: 1 + 6 + 63 + 525 + 4192,
          leafCount: 4192,
          unitTypeCounts: { chapter: 525, collection: 1, mishnah: 4192, order: 6, tractate: 63 },
        },
        {
          id: await idOf('bavli'),
          catalogKey: 'bavli',
          titleHe: 'תלמוד בבלי',
          unitCount: 1 + 6 + 40 + 2711 + 5406,
          leafCount: 2711,
          unitTypeCounts: { amud: 5406, collection: 1, daf: 2711, order: 6, tractate: 40 },
        },
        {
          id: await idOf('shulchan-arukh'),
          catalogKey: 'shulchan-arukh',
          titleHe: 'שולחן ערוך',
          unitCount: 1 + 4 + 1704 + 13397,
          leafCount: 13397,
          unitTypeCounts: { collection: 1, section: 4, siman: 1704, seif: 13397 },
        },
        {
          id: await idOf('mishneh-torah'),
          catalogKey: 'mishneh-torah',
          titleHe: 'משנה תורה',
          unitCount: 1 + 15 + 88 + 1018 + 15947,
          leafCount: 1018,
          unitTypeCounts: {
            book: 88,
            chapter: 1018,
            collection: 1,
            halacha: 15142,
            mitzvah: 613,
            paragraph: 192,
            section: 15,
          },
        },
      ],
    });
  });
});

describe('Caching of shared content', () => {
  it('lets browsers keep the catalog and the templates, which are the same for everyone', async () => {
    const joshua = await idOf('tanakh.joshua');
    for (const path of [
      '/api/catalog/collections',
      `/api/catalog/units/${joshua}`,
      `/api/catalog/units/${joshua}/children`,
      '/api/catalog/stats',
      '/api/catalog/templates',
      '/api/catalog/search?q=%D7%99%D7%94%D7%95%D7%A9%D7%A2',
    ]) {
      const res = await server.get(path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('cache-control'), path).toBe(
        'public, max-age=60, stale-while-revalidate=86400',
      );
    }
  });

  it('never keeps errors, or anything that needs sign-in', async () => {
    for (const path of ['/api/catalog/units/999999', '/api/catalog/units/abc']) {
      const res = await server.get(path);
      expect(res.status, path).toBeGreaterThanOrEqual(400);
      expect(res.headers.get('cache-control'), path).toBe('no-store');
    }
    const progress = await server.get(`/api/catalog/units/${await idOf('tanakh.joshua')}/progress`);
    expect(progress.status).toBe(401);
    expect(progress.headers.get('cache-control')).toBe('no-store');
  });
});
