/**
 * Editing a track's content, starting over, and a unit's progress in the user's tracks,
 * end-to-end with "today" fixed to 3 Dec 2026.
 */
import type { PGlite } from '@electric-sql/pglite';
import type { Stats, Today, Track, TrackSchedule, UnitProgress } from '@learning-tracker/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestAuth, type TestAuth } from './helpers/auth.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

let pg: PGlite;
let auth: TestAuth;
let server: TestServer;
let ruth: number;
let ruthChapters: number[];
let esther: number;
let track: string;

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

const mark = (unitId: number) =>
  call('PUT', `/api/tracks/${track}/progress/${unitId}`, USER_A).then((r) =>
    expect(r.status).toBe(200),
  );
const setContent = (unitIds: unknown, userId: string | null = USER_A) =>
  call<Track>('PUT', `/api/tracks/${track}/content`, userId, { unitIds });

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
     where catalog_key ~ '^tanakh\\.(ruth|esther)(\\.|$)' order by sort_path`,
  );
  ruth = rows.find((r) => r.key === 'tanakh.ruth')!.id;
  esther = rows.find((r) => r.key === 'tanakh.esther')!.id;
  ruthChapters = rows.filter((r) => r.key.startsWith('tanakh.ruth.')).map((r) => r.id);
  server = await startTestServer({
    db: testDb.db,
    verifyToken: auth.verifyToken,
    now: () => new Date('2026-12-03T10:00:00Z'),
  });
});

beforeEach(async () => {
  await pg.query('delete from public.tracks');
  const { body } = await call<Track>('POST', '/api/tracks', USER_A, {
    title: 'מגילות',
    unitIds: [ruth, esther],
    schedule: { kind: 'custom', startDate: '2026-11-01', endDate: '2026-11-14' },
  });
  track = body.data.id;
});

afterAll(async () => {
  await server?.close();
  await pg?.close();
});

describe('PUT /api/tracks/:trackId/content', () => {
  it('replaces the content, keeping progress only on units that stay', async () => {
    await mark(ruthChapters[0]!);
    await mark(ruthChapters[3]!);
    // Ruth 1–2 as a range of chapters, then Esther.
    const { status, body } = await setContent([ruthChapters[0], ruthChapters[1], esther]);
    expect(status).toBe(200);
    expect(body.data).toMatchObject({ leafCount: 12, completedCount: 1 });
    expect(body.data.units.map((u) => u.id)).toEqual([ruthChapters[0], ruthChapters[1], esther]);

    // The removed chapter comes back unlearned.
    expect((await setContent([ruth])).body.data).toMatchObject({ leafCount: 4, completedCount: 1 });
  });

  it('rejects invalid content and leaves the track unchanged', async () => {
    expect((await setContent([])).status).toBe(400);
    expect((await setContent([ruth, ruth])).status).toBe(400);
    expect((await setContent([999_999])).status).toBe(400);
    expect((await setContent([ruth, ruthChapters[0]])).status).toBe(409);
    const { body } = await call<Track>('GET', `/api/tracks/${track}`, USER_A);
    expect(body.data.leafCount).toBe(14);
  });

  it('is limited to the owner', async () => {
    expect((await setContent([ruth], USER_B)).status).toBe(404);
    expect((await setContent([ruth], null)).status).toBe(401);
  });
});

describe('PUT /api/tracks/:trackId/days/:date/through', () => {
  // 14 chapters in 14 days: one a day from 1 November.
  const through = (date: string, userId: string | null = USER_A) =>
    call('PUT', `/api/tracks/${track}/days/${date}/through`, userId);
  const completed = async () =>
    (await call<Track>('GET', `/api/tracks/${track}`, USER_A)).body.data.completedCount;

  it('marks everything through the day, keeping what was already marked', async () => {
    await mark(ruthChapters[0]!);
    expect((await through('2026-11-03')).status).toBe(204);
    expect(await completed()).toBe(3);
    // An earlier day never unmarks.
    expect((await through('2026-11-01')).status).toBe(204);
    expect(await completed()).toBe(3);
  });

  it('rejects other users and dates outside the schedule', async () => {
    expect((await through('2026-11-03', USER_B)).status).toBe(404);
    expect((await through('2026-11-03', null)).status).toBe(401);
    expect((await through('2026-11-15')).status).toBe(400);
    expect((await through('x')).status).toBe(400);
    expect(await completed()).toBe(0);
  });
});

describe('a track with chosen study days', () => {
  it('has no learning, and no delay, on the other days', async () => {
    // Ruth (4 chapters) on Mondays and Tuesdays. Today, 3 December 2026, is a Thursday.
    const created = await call<Track>('POST', '/api/tracks', USER_A, {
      title: 'שני ושלישי',
      unitIds: [ruth],
      schedule: {
        kind: 'custom',
        startDate: '2026-11-30',
        endDate: '2026-12-08',
        studyDays: [1, 2],
      },
    });
    const id = created.body.data.id;
    const schedule = await call<TrackSchedule>('GET', `/api/tracks/${id}/schedule`, USER_A);
    expect(schedule.body.data.daysBehind).toBe(2);
    expect(schedule.body.data.days.map((d) => [d.status, d.units.length])).toEqual([
      ['missed', 1],
      ['missed', 1],
      ['rest', 0],
      ['rest', 0],
      ['rest', 0],
      ['rest', 0],
      ['rest', 0],
      ['upcoming', 1],
      ['upcoming', 1],
    ]);
    const today = await call<Today>('GET', '/api/today', USER_A);
    expect(today.body.data.tracks.find((t) => t.id === id)).toMatchObject({
      status: 'active',
      day: { status: 'rest', units: [] },
    });
    const stats = await call<Stats>('GET', `/api/stats?trackId=${id}`, USER_A);
    expect(stats.body.data.skippedDays).toBe(2);
    // "Learned up to here" on a day without learning marks the days before it.
    await call('PUT', `/api/tracks/${id}/days/2026-12-03/through`, USER_A);
    const track = await call<Track>('GET', `/api/tracks/${id}`, USER_A);
    expect(track.body.data.completedCount).toBe(2);
  });
});

describe('POST /api/tracks/:trackId/restart', () => {
  it('clears the progress and moves custom dates to today, keeping the length', async () => {
    await mark(ruthChapters[0]!);
    const { status, body } = await call<Track>('POST', `/api/tracks/${track}/restart`, USER_A);
    expect(status).toBe(200);
    expect(body.data.completedCount).toBe(0);
    expect(body.data.schedule).toEqual({
      kind: 'custom',
      startDate: '2026-12-03',
      endDate: '2026-12-16',
      studyDays: [0, 1, 2, 3, 4, 5, 6],
    });
  });

  it('keeps the study days, and as many of them', async () => {
    // 1 November 2026 is a Sunday: 10 study days until the 12th. Today is a Thursday.
    const created = await call<Track>('POST', '/api/tracks', USER_A, {
      title: 'בלי שישי ושבת',
      unitIds: [ruth],
      schedule: {
        kind: 'custom',
        startDate: '2026-11-01',
        endDate: '2026-11-14',
        studyDays: [4, 0, 1, 2, 3],
      },
    });
    const { body } = await call<Track>(
      'POST',
      `/api/tracks/${created.body.data.id}/restart`,
      USER_A,
    );
    expect(body.data.schedule).toEqual({
      kind: 'custom',
      startDate: '2026-12-03',
      endDate: '2026-12-16',
      studyDays: [0, 1, 2, 3, 4],
    });
  });

  it('keeps the dates of an annual plan', async () => {
    const created = await call<Track>('POST', '/api/tracks', USER_A, {
      title: 'שנתי',
      unitIds: [ruth],
      schedule: { kind: 'annual', hebrewYear: 5787 },
    });
    const { body } = await call<Track>(
      'POST',
      `/api/tracks/${created.body.data.id}/restart`,
      USER_A,
    );
    expect(body.data.schedule).toEqual(created.body.data.schedule);
  });

  it("does not touch another user's track", async () => {
    await mark(ruthChapters[0]!);
    expect((await call('POST', `/api/tracks/${track}/restart`, USER_B)).status).toBe(404);
    const { body } = await call<Track>('GET', `/api/tracks/${track}`, USER_A);
    expect(body.data.completedCount).toBe(1);
  });
});

describe('GET /api/catalog/units/:unitId/progress', () => {
  const progress = (unitId: number, userId: string | null) =>
    call<UnitProgress[]>('GET', `/api/catalog/units/${unitId}/progress`, userId);

  it("shows the unit in each of the user's tracks, with the learned leaves", async () => {
    await mark(ruthChapters[1]!);
    const { status, body } = await progress(ruth, USER_A);
    expect(status).toBe(200);
    expect(body.data).toEqual([
      {
        trackId: track,
        title: 'מגילות',
        leafCount: 4,
        completedCount: 1,
        completedUnitIds: [ruthChapters[1]],
      },
    ]);
  });

  it('counts only the part of the unit that the track contains', async () => {
    await setContent([ruthChapters[0], ruthChapters[1]]);
    expect((await progress(ruth, USER_A)).body.data[0]).toMatchObject({ leafCount: 2 });
    expect((await progress(esther, USER_A)).body.data).toEqual([]);
  });

  it('is private and requires signing in', async () => {
    expect((await progress(ruth, USER_B)).body.data).toEqual([]);
    expect((await progress(ruth, null)).status).toBe(401);
    expect((await call('GET', '/api/catalog/units/x/progress', USER_A)).status).toBe(400);
  });
});
