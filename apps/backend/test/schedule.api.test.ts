/**
 * Daily board, marking and /api/today end-to-end, with "today" fixed to 3 Dec 2026 (23 Kislev 5787).
 */
import type { PGlite } from '@electric-sql/pglite';
import type {
  DaysChange,
  ProgressChange,
  ScheduleDay,
  Today,
  Track,
  TrackSchedule,
} from '@learning-tracker/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAuth, type TestAuth } from './helpers/auth.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NOW = new Date('2026-12-03T10:00:00Z');

let pg: PGlite;
let auth: TestAuth;
let server: TestServer;
let tanakh: string;
let psalms: string;
let unscheduled: string;
let psalm1: number;

type Body<T> = { data?: T; error?: { code: string; message: string } };

async function call<T>(method: string, path: string, userId: string, body?: unknown) {
  const headers: Record<string, string> = { Authorization: `Bearer ${await auth.sign(userId)}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await server.request(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : {}) as Body<T> };
}

const create = async (body: unknown) =>
  (await call<Track>('POST', '/api/tracks', USER_A, body)).body.data!.id;

const titles = (day: ScheduleDay) => day.units.map((u) => u.titleHe);

beforeAll(async () => {
  auth = await createTestAuth();
  const testDb = await createTestDatabase();
  pg = testDb.pg;
  await pg.query(`insert into auth.users (id, email) values ($1, 'a@x'), ($2, 'b@x')`, [
    USER_A,
    USER_B,
  ]);
  const ids = await pg.query<{ key: string; id: number }>(
    `select catalog_key as key, id::int as id from public.content_units
     where catalog_key in ('tanakh.psalms', 'tanakh.psalms.1')`,
  );
  const unit = Object.fromEntries(ids.rows.map((r) => [r.key, r.id]));
  psalm1 = unit['tanakh.psalms.1']!;
  server = await startTestServer({ db: testDb.db, verifyToken: auth.verifyToken, now: () => NOW });

  tanakh = await create({
    title: 'תנ״ך בשנה',
    templateKey: 'tanakh.annual',
    schedule: { kind: 'annual', hebrewYear: 5787 },
  });
  psalms = await create({
    title: 'תהילים ב־60 יום',
    unitIds: [unit['tanakh.psalms']],
    schedule: { kind: 'custom', startDate: '2026-11-11', endDate: '2027-01-09' },
  });
  unscheduled = await create({ title: 'בלי לוח', unitIds: [psalm1], schedule: { kind: 'none' } });
  await create({
    title: 'בעתיד',
    unitIds: [psalm1],
    schedule: { kind: 'custom', startDate: '2027-01-01', endDate: '2027-01-10' },
  });

  // Days 1–80 of the Tanakh track were learned (3 chapters a day → the first 240 chapters),
  // and days 1–22 of Psalms (the first 66 chapters).
  for (const [track, count] of [
    [tanakh, 240],
    [psalms, 66],
  ] as const) {
    await pg.query(
      `insert into public.progress (track_id, owner_id, unit_id)
       select $1, $2, l.id
       from public.track_items i
       join public.content_units u on u.id = i.unit_id
       join public.content_units l on l.root_id = u.root_id and l.is_leaf and l.sort_path[1:u.depth + 1] = u.sort_path
       where i.track_id = $1
       order by l.sort_path limit $3`,
      [track, USER_A, count],
    );
  }
});

afterAll(async () => {
  await server?.close();
  await pg?.close();
});

describe('GET /api/tracks/:trackId/schedule', () => {
  it('lays out the annual Tanakh with the extra chapters on the first days', async () => {
    const { status, body } = await call<TrackSchedule>(
      'GET',
      `/api/tracks/${tanakh}/schedule`,
      USER_A,
    );
    expect(status).toBe(200);
    const s = body.data!;
    expect(s).toMatchObject({
      today: '2026-12-03',
      startDate: '2026-09-12',
      endDate: '2027-10-01',
      dayCount: 385,
      leafCount: 929,
      completedCount: 240,
      daysBehind: 2,
    });
    expect(s.days).toHaveLength(385);
    expect(titles(s.days[0]!)).toEqual(['בראשית א׳', 'בראשית ב׳', 'בראשית ג׳']);
    expect(s.days[158]!.units).toHaveLength(3);
    expect(s.days[159]!.units).toHaveLength(2);
    expect(titles(s.days[384]!)).toEqual(['דברי הימים ב ל״ה', 'דברי הימים ב ל״ו']);
  });

  it('marks each day with its status', async () => {
    const { body } = await call<TrackSchedule>(
      'GET',
      `/api/tracks/${tanakh}/schedule?from=2026-11-30&to=2026-12-05`,
      USER_A,
    );
    expect(body.data!.days.map((d) => [d.date, d.dayNumber, d.status])).toEqual([
      ['2026-11-30', 80, 'done'],
      ['2026-12-01', 81, 'missed'],
      ['2026-12-02', 82, 'missed'],
      ['2026-12-03', 83, 'today'],
      ['2026-12-04', 84, 'upcoming'],
      ['2026-12-05', 85, 'upcoming'],
    ]);
    const today = body.data!.days[3]!;
    expect(today.units.map((u) => [u.parentTitleHe, u.labelHe])).toEqual([
      ['שמואל א', 'ט״ו'],
      ['שמואל א', 'ט״ז'],
      ['שמואל א', 'י״ז'],
    ]);
  });

  it('rejects invalid ranges, tracks without a schedule and other users', async () => {
    expect(
      (await call('GET', `/api/tracks/${tanakh}/schedule?from=2026-13-01`, USER_A)).status,
    ).toBe(400);
    expect((await call('GET', `/api/tracks/${unscheduled}/schedule`, USER_A)).status).toBe(400);
    expect((await call('GET', `/api/tracks/${tanakh}/schedule`, USER_B)).status).toBe(404);
  });
});

describe('marking days and units', () => {
  it('marks today, then a missed day, and answers with the track as it is now', async () => {
    const today = await call<ProgressChange>(
      'PUT',
      `/api/tracks/${tanakh}/days/2026-12-03`,
      USER_A,
    );
    expect(today.status).toBe(200);
    expect(today.body.data!.day).toMatchObject({ status: 'done', completedCount: 3 });

    const missed = await call<ProgressChange>(
      'PUT',
      `/api/tracks/${tanakh}/days/2026-12-01`,
      USER_A,
    );
    const s = (await call<TrackSchedule>('GET', `/api/tracks/${tanakh}/schedule`, USER_A)).body
      .data!;
    expect(s.daysBehind).toBe(1);
    expect(s.completedCount).toBe(246);
    // The answer has what the board would show after loading it again.
    expect(missed.body.data).toEqual({
      trackId: tanakh,
      completedCount: s.completedCount,
      daysBehind: s.daysBehind,
      day: s.days.find((d) => d.date === '2026-12-01'),
    });
  });

  it('is idempotent and can be undone', async () => {
    await call('PUT', `/api/tracks/${tanakh}/days/2026-12-01`, USER_A);
    const undone = await call<ProgressChange>(
      'DELETE',
      `/api/tracks/${tanakh}/days/2026-12-01`,
      USER_A,
    );
    expect(undone.body.data!.day).toMatchObject({ status: 'missed', completedCount: 0 });
  });

  it('allows marking a future day ahead of time', async () => {
    const res = await call<ProgressChange>('PUT', `/api/tracks/${tanakh}/days/2026-12-10`, USER_A);
    expect(res.body.data!.day!.status).toBe('done');
    await call('DELETE', `/api/tracks/${tanakh}/days/2026-12-10`, USER_A);
  });

  it('keeps tracks independent (D17)', async () => {
    const before = (await call<TrackSchedule>('GET', `/api/tracks/${psalms}/schedule`, USER_A)).body
      .data!;
    await call('PUT', `/api/tracks/${tanakh}/days/2027-03-01`, USER_A);
    const after = (await call<TrackSchedule>('GET', `/api/tracks/${psalms}/schedule`, USER_A)).body
      .data!;
    expect(after.completedCount).toBe(before.completedCount);
    await call('DELETE', `/api/tracks/${tanakh}/days/2027-03-01`, USER_A);
  });

  it('rejects dates outside the schedule and invalid dates', async () => {
    expect((await call('PUT', `/api/tracks/${tanakh}/days/2028-01-01`, USER_A)).status).toBe(400);
    expect((await call('PUT', `/api/tracks/${tanakh}/days/today`, USER_A)).status).toBe(400);
    expect((await call('PUT', `/api/tracks/${tanakh}/days/2026-12-03`, USER_B)).status).toBe(404);
  });

  it('marks single units, also in a track without a schedule', async () => {
    const marked = await call<ProgressChange>(
      'PUT',
      `/api/tracks/${unscheduled}/progress/${psalm1}`,
      USER_A,
    );
    expect(marked.status).toBe(200);
    expect(marked.body.data).toEqual({
      trackId: unscheduled,
      completedCount: 1,
      daysBehind: 0,
      day: null,
    });
    const [track] = (await call<Track[]>('GET', '/api/tracks', USER_A)).body.data!.filter(
      (t) => t.id === unscheduled,
    );
    expect(track!.completedCount).toBe(1);
    const undone = await call<ProgressChange>(
      'DELETE',
      `/api/tracks/${unscheduled}/progress/${psalm1}`,
      USER_A,
    );
    expect(undone.body.data!.completedCount).toBe(0);
  });

  it('answers a unit mark with the day it belongs to', async () => {
    const before = (await call<TrackSchedule>('GET', `/api/tracks/${tanakh}/schedule`, USER_A)).body
      .data!;
    const day = before.days.find((d) => d.date === '2026-12-12')!;
    const res = await call<ProgressChange>(
      'PUT',
      `/api/tracks/${tanakh}/progress/${day.units[0]!.id}`,
      USER_A,
    );
    expect(res.body.data!.completedCount).toBe(before.completedCount + 1);
    expect(res.body.data!.day).toMatchObject({ date: '2026-12-12', completedCount: 1 });
    await call('DELETE', `/api/tracks/${tanakh}/progress/${day.units[0]!.id}`, USER_A);
  });

  it('answers 404 for a unit that is not in the track', async () => {
    const res = await call('PUT', `/api/tracks/${unscheduled}/progress/1`, USER_A);
    expect(res.status).toBe(404);
  });
});

describe('PUT /api/tracks/:trackId/days (several days at once)', () => {
  const setDays = (body: unknown, track = tanakh, user = USER_A) =>
    call<DaysChange>('PUT', `/api/tracks/${track}/days`, user, body);
  const board = async () =>
    (await call<TrackSchedule>('GET', `/api/tracks/${tanakh}/schedule`, USER_A)).body.data!;

  it('marks several days in one request and answers with the track as it is now', async () => {
    const before = await board();
    const dates = ['2026-12-01', '2026-12-02', '2026-12-05'];
    const res = await setDays({ dates: [...dates, '2026-12-01'], completed: true });
    expect(res.status).toBe(200);
    const after = await board();
    expect(after.completedCount).toBe(before.completedCount + 9);
    expect(after.daysBehind).toBe(before.daysBehind - 2);
    // The answer has what the board would show after loading it again, in the schedule's order.
    expect(res.body.data).toEqual({
      trackId: tanakh,
      completedCount: after.completedCount,
      daysBehind: after.daysBehind,
      days: after.days.filter((d) => dates.includes(d.date)),
    });
  });

  it('unmarks them again, also days that were marked one by one', async () => {
    await call('PUT', `/api/tracks/${tanakh}/days/2026-12-06`, USER_A);
    const res = await setDays({
      dates: ['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06'],
      completed: false,
    });
    expect(res.body.data!.days.map((d) => [d.status, d.completedCount])).toEqual([
      ['missed', 0],
      ['missed', 0],
      ['upcoming', 0],
      ['upcoming', 0],
    ]);
  });

  it('changes nothing when one of the dates is outside the schedule', async () => {
    const before = await board();
    const res = await setDays({ dates: ['2026-12-01', '2028-01-01'], completed: true });
    expect(res.status).toBe(400);
    expect((await board()).completedCount).toBe(before.completedCount);
  });

  it('rejects invalid bodies, tracks without a schedule and other users', async () => {
    for (const body of [
      {},
      { dates: [], completed: true },
      { dates: ['2026-12-01'] },
      { dates: ['2026-12-01'], completed: 'yes' },
      { dates: ['today'], completed: true },
      { dates: ['2026-12-01'], completed: true, extra: 1 },
      { dates: Array.from({ length: 1001 }, () => '2026-12-01'), completed: true },
      ['2026-12-01'],
    ]) {
      expect((await setDays(body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    expect((await setDays({ dates: ['2026-12-01'], completed: true }, unscheduled)).status).toBe(
      400,
    );
    expect((await setDays({ dates: ['2026-12-01'], completed: true }, tanakh, USER_B)).status).toBe(
      404,
    );
  });
});

describe('GET /api/today', () => {
  it("gives today's portion of every track", async () => {
    const { status, body } = await call<Today>('GET', '/api/today', USER_A);
    expect(status).toBe(200);
    expect(body.data!.date).toBe('2026-12-03');
    const byTitle = Object.fromEntries(body.data!.tracks.map((t) => [t.title, t]));
    expect(byTitle['תנ״ך בשנה']).toMatchObject({
      status: 'active',
      daysBehind: 2,
      completedCount: 243,
    });
    expect(byTitle['תנ״ך בשנה']!.day!.status).toBe('done');
    expect(byTitle['תהילים ב־60 יום']).toMatchObject({ status: 'active', daysBehind: 0 });
    expect(titles(byTitle['תהילים ב־60 יום']!.day!)).toEqual([
      'תהילים ס״ז',
      'תהילים ס״ח',
      'תהילים ס״ט',
    ]);
    expect(byTitle['בלי לוח']).toMatchObject({ status: 'unscheduled', day: null, tomorrow: null });
    expect(byTitle['בעתיד']).toMatchObject({ status: 'notStarted', day: null });
  });

  it("gives tomorrow's portion too, as the board shows it", async () => {
    const { body } = await call<Today>('GET', '/api/today', USER_A);
    const track = body.data!.tracks.find((t) => t.title === 'תהילים ב־60 יום')!;
    const board = (
      await call<TrackSchedule>(
        'GET',
        `/api/tracks/${psalms}/schedule?from=2026-12-04&to=2026-12-04`,
        USER_A,
      )
    ).body.data!;
    expect(track.tomorrow).toEqual(board.days[0]);
    expect(track.tomorrow!.status).toBe('upcoming');
  });

  it('is empty for a user without tracks', async () => {
    const { body } = await call<Today>('GET', '/api/today', USER_B);
    expect(body.data!.tracks).toEqual([]);
  });
});
