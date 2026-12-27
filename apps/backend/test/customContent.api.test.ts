/** Private books end-to-end: creating, changing, deleting, using them in tracks, and privacy. */
import type { PGlite } from '@electric-sql/pglite';
import type { ContentUnit, CustomBook, Track, TrackSchedule } from '@learning-tracker/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestAuth, type TestAuth } from './helpers/auth.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

let pg: PGlite;
let auth: TestAuth;
let server: TestServer;

type Body<T> = { data: T; error?: { code: string; message: string } };

async function call<T>(method: string, path: string, userId: string | null, body?: unknown) {
  const headers: Record<string, string> = {};
  if (userId) headers.Authorization = `Bearer ${await auth.sign(userId)}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await server.request(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : {}) as Body<T> };
}

const createBook = async (title: string, unitType = 'chapter', unitCount = 3) => {
  const { status, body } = await call<CustomBook>('POST', '/api/my-books', USER_A, {
    title,
    unitType,
    unitCount,
  });
  expect(status).toBe(201);
  return body.data;
};
const unitsOf = async (id: number) =>
  (await call<ContentUnit[]>('GET', `/api/my-books/${id}/units`, USER_A)).body.data;
const patch = (id: number, body: unknown, userId: string | null = USER_A) =>
  call<CustomBook>('PATCH', `/api/my-books/${id}`, userId, body);
const createTrack = async (unitIds: number[]) =>
  (
    await call<Track>('POST', '/api/tracks', USER_A, {
      title: 'מסלול',
      unitIds,
      schedule: { kind: 'custom', startDate: '2026-12-01', endDate: '2026-12-02' },
    })
  ).body.data;

beforeAll(async () => {
  auth = await createTestAuth();
  const testDb = await createTestDatabase();
  pg = testDb.pg;
  await pg.query(`insert into auth.users (id, email) values ($1, 'a@x'), ($2, 'b@x')`, [
    USER_A,
    USER_B,
  ]);
  server = await startTestServer({ db: testDb.db, verifyToken: auth.verifyToken });
});

beforeEach(async () => {
  await pg.query('delete from public.tracks');
  await pg.query('delete from public.content_units where owner_id is not null');
});

afterAll(async () => {
  await server?.close();
  await pg?.close();
});

describe('POST /api/my-books', () => {
  it('creates a book with its units', async () => {
    const book = await createBook('  מסילת ישרים ', 'chapter', 26);
    expect(book).toMatchObject({
      titleHe: 'מסילת ישרים',
      catalogKey: null,
      unitType: 'book',
      depth: 0,
      isLeaf: false,
      leafCount: 26,
      leafType: 'chapter',
    });
    const units = await unitsOf(book.id);
    expect(units).toHaveLength(26);
    expect(units[14]).toMatchObject({ titleHe: 'מסילת ישרים ט״ו', labelHe: 'ט״ו', number: 15 });
    const list = await call<CustomBook[]>('GET', '/api/my-books', USER_A);
    expect(list.body.data.map((b) => b.id)).toEqual([book.id]);
  });

  it('starts a tractate at daf ב׳, and numbers pages and lessons with digits', async () => {
    const labels = async (type: string) =>
      (await unitsOf((await createBook(type, type, 2)).id)).map((u) => u.labelHe);
    expect(await labels('daf')).toEqual(['ב׳', 'ג׳']);
    expect(await labels('siman')).toEqual(['א׳', 'ב׳']);
    expect(await labels('page')).toEqual(['1', '2']);
    expect(await labels('lesson')).toEqual(['1', '2']);
  });

  it('creates the longest book', async () => {
    const book = await createBook('ארוך', 'daf', 900);
    expect((await unitsOf(book.id)).at(-1)!.labelHe).toBe('תתק״א');
  });

  it.each([
    [{ title: ' ', unitType: 'chapter', unitCount: 1 }],
    [{ title: 'x'.repeat(121), unitType: 'chapter', unitCount: 1 }],
    [{ title: 'x', unitType: 'collection', unitCount: 1 }],
    [{ title: 'x', unitType: 'chapter', unitCount: 0 }],
    [{ title: 'x', unitType: 'chapter', unitCount: 901 }],
    [{ title: 'x', unitType: 'chapter', unitCount: 1.5 }],
    [{ title: 'x', unitType: 'chapter', unitCount: 1, ownerId: USER_B }],
    [{ title: 'x' }],
    [[]],
  ])('rejects %j', async (body) => {
    expect((await call('POST', '/api/my-books', USER_A, body)).status).toBe(400);
  });
});

describe('PATCH /api/my-books/:bookId', () => {
  it('renames the book and its units, and adds units at the end', async () => {
    const { id } = await createBook('ישן', 'page', 2);
    const { status, body } = await patch(id, { title: 'חדש', unitCount: 4 });
    expect(status).toBe(200);
    expect(body.data).toMatchObject({ titleHe: 'חדש', leafCount: 4, leafType: 'page' });
    expect((await unitsOf(id)).map((u) => u.titleHe)).toEqual(['חדש 1', 'חדש 2', 'חדש 3', 'חדש 4']);
  });

  it('removes units of a book that a track holds as a whole, with their progress', async () => {
    const { id } = await createBook('ספר', 'chapter', 4);
    const units = await unitsOf(id);
    const track = await createTrack([id]);
    for (const u of [units[0]!, units[3]!]) {
      await call('PUT', `/api/tracks/${track.id}/progress/${u.id}`, USER_A);
    }
    expect((await patch(id, { unitCount: 2 })).body.data.leafCount).toBe(2);
    const { body } = await call<Track>('GET', `/api/tracks/${track.id}`, USER_A);
    expect(body.data).toMatchObject({ leafCount: 2, completedCount: 1 });
  });

  it('refuses to remove units that a track lists one by one', async () => {
    const { id } = await createBook('ספר', 'chapter', 4);
    await createTrack([(await unitsOf(id))[3]!.id]);
    expect((await patch(id, { title: 'אחר', unitCount: 3 })).status).toBe(409);
    const { body } = await call<CustomBook>('GET', `/api/my-books/${id}`, USER_A);
    expect(body.data).toMatchObject({ titleHe: 'ספר', leafCount: 4 }); // nothing changed
  });

  it('rejects invalid changes', async () => {
    const { id } = await createBook('ספר');
    for (const body of [{}, { unitType: 'daf' }, { unitCount: 0 }, { title: '' }]) {
      expect((await patch(id, body)).status).toBe(400);
    }
  });
});

describe('DELETE /api/my-books/:bookId', () => {
  it('deletes an unused book with its units, but not one that a track uses', async () => {
    const { id } = await createBook('ספר');
    const track = await createTrack([(await unitsOf(id))[0]!.id]);
    expect((await call('DELETE', `/api/my-books/${id}`, USER_A)).status).toBe(409);
    await call('DELETE', `/api/tracks/${track.id}`, USER_A);
    expect((await call('DELETE', `/api/my-books/${id}`, USER_A)).status).toBe(204);
    const { rows } = await pg.query(
      `select id from public.content_units where owner_id is not null`,
    );
    expect(rows).toEqual([]);
  });
});

describe('using a book in a track', () => {
  it('lays it out by days, and reports the type of its units', async () => {
    const book = await createBook('ברכות', 'daf', 3);
    const track = await createTrack([book.id]);
    expect(track).toMatchObject({ leafCount: 3, leafType: 'daf' });
    const { body } = await call<TrackSchedule>('GET', `/api/tracks/${track.id}/schedule`, USER_A);
    expect(body.data.leafType).toBe('daf');
    expect(body.data.days.map((d) => d.units.map((u) => u.titleHe))).toEqual([
      ['ברכות ב׳', 'ברכות ג׳'],
      ['ברכות ד׳'],
    ]);
  });

  it('has no single type when books of different types are combined', async () => {
    const track = await createTrack([
      (await createBook('א', 'daf')).id,
      (await createBook('ב', 'chapter')).id,
    ]);
    expect(track.leafType).toBeNull();
  });
});

describe('privacy', () => {
  it('hides a book from other users and from the public catalog', async () => {
    const { id } = await createBook('ספר סודי שלי');
    for (const [method, path, body] of [
      ['GET', `/api/my-books/${id}`],
      ['GET', `/api/my-books/${id}/units`],
      ['PATCH', `/api/my-books/${id}`, { title: 'x' }],
      ['DELETE', `/api/my-books/${id}`],
      ['GET', `/api/catalog/units/${id}`],
      ['GET', `/api/catalog/units/${id}/children`],
    ] as const) {
      expect((await call(method, path, USER_B, body)).status).toBe(404);
    }
    expect((await call('GET', '/api/my-books', USER_B)).body.data).toEqual([]);
    const search = await call(
      'GET',
      `/api/catalog/search?q=${encodeURIComponent('ספר סודי שלי')}`,
      null,
    );
    expect(search.body.data).toEqual([]);
    // Another user cannot put it in a track either.
    const track = await call('POST', '/api/tracks', USER_B, {
      title: 'x',
      unitIds: [id],
      schedule: { kind: 'none' },
    });
    expect(track.status).toBe(400);
  });

  it('does not treat a shared unit as a custom book', async () => {
    const { rows } = await pg.query<{ id: number }>(
      `select id::int as id from public.content_units where catalog_key = 'tanakh'`,
    );
    const id = rows[0]!.id;
    expect((await call('GET', `/api/my-books/${id}`, USER_A)).status).toBe(404);
    expect((await patch(id, { title: 'x' })).status).toBe(404);
    expect((await call('DELETE', `/api/my-books/${id}`, USER_A)).status).toBe(404);
  });

  it('requires signing in', async () => {
    expect((await call('GET', '/api/my-books', null)).status).toBe(401);
    expect((await call('POST', '/api/my-books', null, {})).status).toBe(401);
  });
});
