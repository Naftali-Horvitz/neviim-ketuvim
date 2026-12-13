/**
 * GET /api/stats, with "today" fixed to 3 Dec 2026 (23 Kislev 5787).
 *
 * Tanakh in a year (from 12 Sep): days 1–80 learned, days 81–82 (1–2 Dec) skipped, today learned.
 * Psalms in 60 days (from 11 Nov): days 1–22 learned (until 2 Dec), today not yet.
 * Each day's chapters were marked on that day at 18:00 in Israel.
 */
import type { PGlite } from '@electric-sql/pglite';
import type { Stats, Track } from '@learning-tracker/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAuth, type TestAuth } from './helpers/auth.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

let pg: PGlite;
let auth: TestAuth;
let server: TestServer;
let tanakh: string;
let psalms: string;

async function get<T>(path: string, userId: string) {
  const res = await server.get(path, { Authorization: `Bearer ${await auth.sign(userId)}` });
  return { status: res.status, body: (await res.json()) as { data?: T; error?: { code: string } } };
}

async function create(body: unknown): Promise<string> {
  const res = await server.request('/api/tracks', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await auth.sign(USER_A)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return ((await res.json()) as { data: Track }).data.id;
}

/** Marks leaves (1-based, in track order) as learned on their scheduled day (3 per day). */
const learn = (track: string, startDate: string, upTo: number, extra: number[] = []) =>
  pg.query(
    `insert into public.progress (track_id, owner_id, unit_id, completed_at)
     select $1, $2, x.id, (($3::date + ((x.rn - 1) / 3)::int) + time '16:00') at time zone 'UTC'
     from (
       select l.id, row_number() over (order by i.position, l.sort_path)::int as rn
       from public.track_items i
       join public.content_units u on u.id = i.unit_id
       join public.content_units l
         on l.root_id = u.root_id and l.is_leaf and l.sort_path[1:u.depth + 1] = u.sort_path
       where i.track_id = $1
     ) x
     where x.rn <= $4 or x.rn = any($5::int[])`,
    [track, USER_A, startDate, upTo, extra],
  );

beforeAll(async () => {
  auth = await createTestAuth();
  const testDb = await createTestDatabase();
  pg = testDb.pg;
  await pg.query(`insert into auth.users (id, email) values ($1, 'a@x'), ($2, 'b@x')`, [
    USER_A,
    USER_B,
  ]);
  server = await startTestServer({
    db: testDb.db,
    verifyToken: auth.verifyToken,
    now: () => new Date('2026-12-03T10:00:00Z'),
  });
  tanakh = await create({
    title: 'תנ״ך בשנה',
    templateKey: 'tanakh.annual',
    schedule: { kind: 'annual', hebrewYear: 5787 },
  });
  const book = (
    await pg.query<{ id: number }>(
      `select id::int as id from public.content_units where catalog_key = 'tanakh.psalms'`,
    )
  ).rows[0]!.id;
  psalms = await create({
    title: 'תהילים ב־60 יום',
    unitIds: [book],
    schedule: { kind: 'custom', startDate: '2026-11-11', endDate: '2027-01-09' },
  });
  await learn(tanakh, '2026-09-12', 240, [247, 248, 249]);
  await learn(psalms, '2026-11-11', 66);
});

afterAll(async () => {
  await server?.close();
  await pg?.close();
});

const calendar = (s: Stats) => s.calendar.map((d) => [d.date, d.status]);

describe('GET /api/stats — all tracks', () => {
  it('counts learning days, fully completed, partial and skipped days', async () => {
    const { status, body } = await get<Stats>('/api/stats?from=2026-11-29&to=2026-12-05', USER_A);
    expect(status).toBe(200);
    expect(body.data).toMatchObject({
      today: '2026-12-03',
      trackId: null,
      leafCount: 1079,
      completedCount: 309,
      activeDays: 83,
      completedDays: 80,
      partialDays: 2,
      skippedDays: 0,
    });
    expect(body.data!.tracks.map((t) => [t.title, t.completedCount, t.daysBehind])).toEqual([
      ['תנ״ך בשנה', 243, 2],
      ['תהילים ב־60 יום', 66, 0],
    ]);
    expect(calendar(body.data!)).toEqual([
      ['2026-11-29', 'done'],
      ['2026-11-30', 'done'],
      ['2026-12-01', 'partial'],
      ['2026-12-02', 'partial'],
      ['2026-12-03', 'today'],
      ['2026-12-04', 'upcoming'],
      ['2026-12-05', 'upcoming'],
    ]);
    expect(body.data!.calendar[4]).toMatchObject({ scheduledCount: 6, completedCount: 3 });
  });

  it('defaults the calendar to the last 35 days', async () => {
    const { body } = await get<Stats>('/api/stats', USER_A);
    expect(body.data!.calendar).toHaveLength(35);
    expect(body.data!.calendar.at(-1)!.date).toBe('2026-12-03');
  });
});

describe('GET /api/stats — one track', () => {
  it('shows skipped days of the track and counts today when it is done', async () => {
    const { body } = await get<Stats>(
      `/api/stats?trackId=${tanakh}&from=2026-11-30&to=2026-12-03`,
      USER_A,
    );
    expect(body.data).toMatchObject({
      trackId: tanakh,
      leafCount: 929,
      completedCount: 243,
      activeDays: 81,
      completedDays: 81,
      partialDays: 0,
      skippedDays: 2,
    });
    expect(calendar(body.data!)).toEqual([
      ['2026-11-30', 'done'],
      ['2026-12-01', 'skipped'],
      ['2026-12-02', 'skipped'],
      ['2026-12-03', 'done'],
    ]);
  });

  it("answers 404 for another user's track and 400 for an invalid id", async () => {
    expect((await get(`/api/stats?trackId=${tanakh}`, USER_B)).status).toBe(404);
    expect((await get('/api/stats?trackId=12', USER_A)).status).toBe(400);
  });
});

describe('GET /api/stats — validation and empty state', () => {
  it.each([
    '/api/stats?from=2026-12-05&to=2026-12-01',
    '/api/stats?from=2025-01-01&to=2026-12-01',
    '/api/stats?from=2026-02-30',
  ])('rejects %s (400)', async (path) => {
    expect((await get(path, USER_A)).status).toBe(400);
  });

  it('is all zeros for a user without tracks', async () => {
    const { body } = await get<Stats>('/api/stats', USER_B);
    expect(body.data).toMatchObject({
      leafCount: 0,
      completedCount: 0,
      activeDays: 0,
      completedDays: 0,
      skippedDays: 0,
      tracks: [],
    });
    expect(body.data!.calendar.every((d) => d.status === 'rest')).toBe(true);
  });
});
