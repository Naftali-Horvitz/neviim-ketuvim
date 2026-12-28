/**
 * Templates and /api/tracks end-to-end: real app → token verification → withUser (RLS) → PGlite.
 */
import type { PGlite } from '@electric-sql/pglite';
import type { Track, TrackSummary, TrackTemplate } from '@learning-tracker/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAuth, type TestAuth } from './helpers/auth.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MISSING = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

let pg: PGlite;
let auth: TestAuth;
let server: TestServer;
const unit: Record<string, number> = {};

type Body<T> = { data?: T; error?: { code: string; message: string } };

beforeAll(async () => {
  auth = await createTestAuth();
  const testDb = await createTestDatabase();
  pg = testDb.pg;
  await pg.query(`insert into auth.users (id, email) values ($1, 'a@x'), ($2, 'b@x')`, [
    USER_A,
    USER_B,
  ]);
  const { rows } = await pg.query<{ key: string; id: number }>(
    `select catalog_key as key, id::int as id from public.content_units
     where catalog_key in ('tanakh', 'tanakh.psalms', 'tanakh.psalms.1', 'tanakh.psalms.2', 'tanakh.psalms.3', 'tanakh.proverbs')`,
  );
  for (const r of rows) unit[r.key] = r.id;
  server = await startTestServer({ db: testDb.db, verifyToken: auth.verifyToken });
});

afterAll(async () => {
  await server?.close();
  await pg?.close();
});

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

const create = (userId: string, body: unknown) => call<Track>('POST', '/api/tracks', userId, body);

describe('GET /api/catalog/templates', () => {
  it('lists the templates with their content and size, without signing in', async () => {
    const { status, body } = await call<TrackTemplate[]>('GET', '/api/catalog/templates', null);
    expect(status).toBe(200);
    expect(body.data!.map((t) => [t.catalogKey, t.scheduleKind, t.leafCount])).toEqual([
      ['tanakh.annual', 'annual', 929],
      ['tanakh.neviim-ketuvim.annual', 'annual', 742],
      ['bavli.daf-yomi', 'fixed_cycle', 2711],
      ['mishnah.mishnah-yomit', 'fixed_cycle', 4192],
      ['mishnah.perek-yomi', 'fixed_cycle', 525],
      ['tanakh.929', 'fixed_cycle', 929],
      ['tanakh.nach-yomi', 'fixed_cycle', 742],
      ['rambam.3-chapters', 'fixed_cycle', 1018],
      ['rambam.1-chapter', 'fixed_cycle', 1018],
    ]);
    expect(body.data![0]!.cycle).toBeNull();
    expect(body.data![1]!.units.map((u) => [u.catalogKey, u.leafCount])).toEqual([
      ['tanakh.neviim', 380],
      ['tanakh.ketuvim', 362],
    ]);
  });
});

describe('POST /api/tracks', () => {
  it('creates an annual track from a template', async () => {
    const { status, body } = await create(USER_A, {
      title: '  תנ״ך בשנה ',
      templateKey: 'tanakh.annual',
      schedule: { kind: 'annual', hebrewYear: 5787 },
    });
    expect(status).toBe(201);
    expect(body.data).toMatchObject({
      title: 'תנ״ך בשנה',
      templateKey: 'tanakh.annual',
      schedule: { kind: 'annual', startDate: '2026-09-12', endDate: '2027-10-01' },
      leafCount: 929,
      units: [{ id: unit.tanakh, catalogKey: 'tanakh', unitType: 'collection', leafCount: 929 }],
    });
  });

  it('creates a template track that starts mid-year (custom dates)', async () => {
    const { status, body } = await create(USER_A, {
      title: 'נביאים וכתובים',
      templateKey: 'tanakh.neviim-ketuvim.annual',
      schedule: { kind: 'custom', startDate: '2026-12-03', endDate: '2027-10-01' },
    });
    expect(status).toBe(201);
    expect(body.data!.schedule).toEqual({
      kind: 'custom',
      startDate: '2026-12-03',
      endDate: '2027-10-01',
      studyDays: [0, 1, 2, 3, 4, 5, 6],
    });
    expect(body.data!.leafCount).toBe(742);
  });

  it('creates a track from chosen units, including a range of chapters, in the given order', async () => {
    const { status, body } = await create(USER_A, {
      title: 'משלי ותהילים א׳–ג׳',
      unitIds: [
        unit['tanakh.proverbs'],
        unit['tanakh.psalms.1'],
        unit['tanakh.psalms.2'],
        unit['tanakh.psalms.3'],
      ],
      schedule: { kind: 'none' },
    });
    expect(status).toBe(201);
    expect(body.data!.schedule).toEqual({ kind: 'none' });
    expect(body.data!.leafCount).toBe(34);
    expect(body.data!.units.map((u) => u.catalogKey)).toEqual([
      'tanakh.proverbs',
      'tanakh.psalms.1',
      'tanakh.psalms.2',
      'tanakh.psalms.3',
    ]);
  });

  it('allows content that overlaps another track of the user (tracks are independent)', async () => {
    const { status } = await create(USER_A, {
      title: 'תהילים ב־60 יום',
      unitIds: [unit['tanakh.psalms']],
      schedule: { kind: 'custom', startDate: '2026-11-11', endDate: '2027-01-09' },
    });
    expect(status).toBe(201);
  });

  it('rejects a unit that contains another unit of the same track (409)', async () => {
    const { status, body } = await create(USER_A, {
      title: 'x',
      unitIds: [unit['tanakh.psalms.2'], unit['tanakh.psalms']],
      schedule: { kind: 'none' },
    });
    expect(status).toBe(409);
    expect(body.error!.code).toBe('CONFLICT');
  });

  it.each([
    ['no title', { templateKey: 'tanakh.annual', schedule: { kind: 'none' } }],
    ['empty title', { title: '  ', templateKey: 'tanakh.annual', schedule: { kind: 'none' } }],
    [
      'both sources',
      { title: 'x', templateKey: 'tanakh.annual', unitIds: [1], schedule: { kind: 'none' } },
    ],
    ['no source', { title: 'x', schedule: { kind: 'none' } }],
    ['unknown template', { title: 'x', templateKey: 'nope', schedule: { kind: 'none' } }],
    ['unknown unit', { title: 'x', unitIds: [999999], schedule: { kind: 'none' } }],
    ['repeated unit', { title: 'x', unitIds: [5, 5], schedule: { kind: 'none' } }],
    ['bad unit id', { title: 'x', unitIds: ['5'], schedule: { kind: 'none' } }],
    [
      'unknown field',
      { title: 'x', templateKey: 'tanakh.annual', schedule: { kind: 'none' }, color: 1 },
    ],
    [
      'bad schedule kind',
      { title: 'x', templateKey: 'tanakh.annual', schedule: { kind: 'weekly' } },
    ],
    [
      'bad year',
      { title: 'x', templateKey: 'tanakh.annual', schedule: { kind: 'annual', hebrewYear: 87 } },
    ],
    [
      'bad date',
      {
        title: 'x',
        templateKey: 'tanakh.annual',
        schedule: { kind: 'custom', startDate: '2026-02-30', endDate: '2026-03-30' },
      },
    ],
    [
      'end before start',
      {
        title: 'x',
        templateKey: 'tanakh.annual',
        schedule: { kind: 'custom', startDate: '2026-12-03', endDate: '2026-12-02' },
      },
    ],
    ...(
      [
        ['no study days', { studyDays: [] }],
        ['an unknown study day', { studyDays: [0, 7] }],
        ['a repeated study day', { studyDays: [1, 1] }],
        ['study days that are not a list', { studyDays: 'all' }],
        // 4–5 December 2026 are a Friday and a Saturday.
        ['a range without a study day', { endDate: '2026-12-05', studyDays: [0, 1] }],
      ] as const
    ).map(([name, schedule]): [string, unknown] => [
      name,
      {
        title: 'x',
        templateKey: 'tanakh.annual',
        schedule: {
          kind: 'custom',
          startDate: '2026-12-04',
          endDate: '2026-12-31',
          ...schedule,
        },
      },
    ]),
    [
      'study days of an annual plan',
      {
        title: 'x',
        templateKey: 'tanakh.annual',
        schedule: { kind: 'annual', hebrewYear: 5787, studyDays: [0] },
      },
    ],
    [
      'too long',
      {
        title: 'x',
        templateKey: 'tanakh.annual',
        schedule: { kind: 'custom', startDate: '2026-01-01', endDate: '2040-01-01' },
      },
    ],
  ])('rejects %s (400)', async (_name, body) => {
    const res = await create(USER_A, body);
    expect(res.status).toBe(400);
    expect(res.body.error!.code).toBe('BAD_REQUEST');
  });

  it('requires a signed-in user', async () => {
    const { status } = await call('POST', '/api/tracks', null, { title: 'x' });
    expect(status).toBe(401);
  });
});

describe('GET /api/tracks', () => {
  it("lists only the signed-in user's tracks, oldest first, never cached", async () => {
    const res = await server.get('/api/tracks', {
      Authorization: `Bearer ${await auth.sign(USER_A)}`,
    });
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const { data } = (await res.json()) as { data: TrackSummary[] };
    expect(data.map((t) => t.title)).toEqual([
      'תנ״ך בשנה',
      'נביאים וכתובים',
      'משלי ותהילים א׳–ג׳',
      'תהילים ב־60 יום',
    ]);
    expect(data[0]).not.toHaveProperty('units');
    const other = await call<TrackSummary[]>('GET', '/api/tracks', USER_B);
    expect(other.body.data).toEqual([]);
  });
});

describe('GET/PATCH/DELETE /api/tracks/:trackId', () => {
  let id: string;

  beforeAll(async () => {
    id = (
      await create(USER_A, {
        title: 'לשינוי',
        unitIds: [unit['tanakh.psalms.1']],
        schedule: { kind: 'none' },
      })
    ).body.data!.id;
  });

  it('returns the track with its units', async () => {
    const { status, body } = await call<Track>('GET', `/api/tracks/${id}`, USER_A);
    expect(status).toBe(200);
    expect(body.data!.units).toHaveLength(1);
  });

  it("answers 404 for another user's track and for a missing one", async () => {
    expect((await call('GET', `/api/tracks/${id}`, USER_B)).status).toBe(404);
    expect((await call('GET', `/api/tracks/${MISSING}`, USER_A)).status).toBe(404);
    expect((await call('PATCH', `/api/tracks/${id}`, USER_B, { title: 'x' })).status).toBe(404);
    expect((await call('DELETE', `/api/tracks/${id}`, USER_B)).status).toBe(404);
  });

  it('answers 400 for an id that is not a UUID', async () => {
    expect((await call('GET', '/api/tracks/12', USER_A)).status).toBe(400);
  });

  it('renames the track', async () => {
    const { status, body } = await call<Track>('PATCH', `/api/tracks/${id}`, USER_A, {
      title: ' שם חדש ',
    });
    expect(status).toBe(200);
    expect(body.data!.title).toBe('שם חדש');
    expect(
      (await call('PATCH', `/api/tracks/${id}`, USER_A, { title: 'x', schedule: {} })).status,
    ).toBe(400);
  });

  it('deletes the track', async () => {
    expect((await call('DELETE', `/api/tracks/${id}`, USER_A)).status).toBe(204);
    expect((await call('GET', `/api/tracks/${id}`, USER_A)).status).toBe(404);
  });
});
