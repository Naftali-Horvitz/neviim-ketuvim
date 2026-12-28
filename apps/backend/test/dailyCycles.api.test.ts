/**
 * Daily cycles (H4): joining a fixed-cycle template from the start of the cycle or from today.
 * Today's portions were taken from @hebcal/learning for 27 December 2026 (a Sunday):
 * Daf Yomi Temurah 7, Mishnah Yomit Nega'im 11:9-10, 929 Isaiah 12; the daily Rambam Testimony
 * 20-22 (three chapters) and Vows 4 (one chapter).
 */
import type { PGlite } from '@electric-sql/pglite';
import type { Track, TrackSchedule, TrackTemplate } from '@learning-tracker/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAuth, type TestAuth } from './helpers/auth.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NOW = new Date('2026-12-27T10:00:00Z');
const TODAY = '2026-12-27';
const ALL = [0, 1, 2, 3, 4, 5, 6];

let pg: PGlite;
let auth: TestAuth;
let server: TestServer;

type Body<T> = { data?: T; error?: { code: string; message: string } };

async function call<T>(method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = { Authorization: `Bearer ${await auth.sign(USER)}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await server.request(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : {}) as Body<T> };
}

const join = (templateKey: string, how: 'start' | 'today' | 'next') =>
  call<Track>('POST', '/api/tracks', {
    title: 'מחזור',
    templateKey,
    schedule: { kind: 'fixed_cycle', join: how },
  });

/** The catalog keys of a track's portion today. */
async function todayKeys(trackId: string) {
  const { body } = await call<TrackSchedule>(
    'GET',
    `/api/tracks/${trackId}/schedule?from=${TODAY}&to=${TODAY}`,
  );
  const ids = body.data!.days[0]!.units.map((u) => u.id);
  const { rows } = await pg.query<{ catalog_key: string }>(
    `select catalog_key from public.content_units where id = any($1::bigint[]) order by sort_path`,
    [ids],
  );
  return { schedule: body.data!, keys: rows.map((r) => r.catalog_key) };
}

beforeAll(async () => {
  auth = await createTestAuth();
  const testDb = await createTestDatabase();
  pg = testDb.pg;
  await pg.query(`insert into auth.users (id, email) values ($1, 'a@x')`, [USER]);
  server = await startTestServer({ db: testDb.db, verifyToken: auth.verifyToken, now: () => NOW });
});

afterAll(async () => {
  await server?.close();
  await pg?.close();
});

describe('daily cycles', () => {
  it('lists each cycle with the dates of the cycle a new track joins', async () => {
    const { body } = await call<TrackTemplate[]>('GET', '/api/catalog/templates');
    const cycles = Object.fromEntries(body.data!.map((t) => [t.catalogKey, t.cycle]));
    expect(cycles).toMatchObject({
      'tanakh.annual': null,
      'bavli.daf-yomi': { startDate: '2020-01-05', endDate: '2027-06-07', studyDays: ALL },
      'mishnah.mishnah-yomit': { startDate: '2021-12-25', endDate: '2027-09-20' },
      'tanakh.929': { startDate: '2025-08-31', endDate: '2029-03-21', studyDays: [0, 1, 2, 3, 4] },
    });
  });

  it('joins Daf Yomi from the start of the cycle: the days that passed are behind', async () => {
    const { status, body } = await join('bavli.daf-yomi', 'start');
    expect(status).toBe(201);
    expect(body.data).toMatchObject({
      studyLevel: 'daf',
      leafCount: 2711,
      schedule: { kind: 'fixed_cycle', startDate: '2020-01-05', endDate: '2027-06-07' },
      units: [{ catalogKey: 'bavli' }],
    });
    const { schedule, keys } = await todayKeys(body.data!.id);
    expect(keys).toEqual(['bavli.temurah.7']);
    expect(schedule.daysBehind).toBe(2548);
  });

  it('joins Daf Yomi from today: only the rest of the cycle, the same daf today', async () => {
    const { body } = await join('bavli.daf-yomi', 'today');
    expect(body.data).toMatchObject({
      leafCount: 2711 - 2548,
      schedule: { kind: 'fixed_cycle', startDate: TODAY, endDate: '2027-06-07' },
    });
    // The rest of Temurah from daf 7, then the next tractates, then the last order.
    const keys = body.data!.units.map((u) => u.catalogKey);
    expect(keys.slice(0, 2)).toEqual(['bavli.temurah.7', 'bavli.temurah.8']);
    expect(keys).toContain('bavli.keritot');
    expect(keys.at(-1)).toBe('bavli.seder-tahorot');
    const { schedule, keys: today } = await todayKeys(body.data!.id);
    expect(today).toEqual(['bavli.temurah.7']);
    expect(schedule.daysBehind).toBe(0);
  });

  it('joins Mishnah Yomit from today with today’s two mishnayot, in their tractate', async () => {
    const { body } = await join('mishnah.mishnah-yomit', 'today');
    expect(body.data!.leafCount).toBe((2096 - 1828) * 2);
    const { schedule, keys } = await todayKeys(body.data!.id);
    expect(keys).toEqual(['mishnah.negaim.11.9', 'mishnah.negaim.11.10']);
    // The book of a mishnah is its tractate (its chapter is numbered).
    expect(schedule.days[0]!.units[0]).toMatchObject({
      parentTitleHe: 'נגעים י״א',
      bookTitleHe: 'נגעים',
    });
  });

  it('joins the next cycle ahead of time, from its start', async () => {
    const { body } = await join('mishnah.perek-yomi', 'next');
    expect(body.data!.schedule).toMatchObject({
      kind: 'fixed_cycle',
      startDate: '2027-12-25',
      endDate: '2029-06-01',
    });
    expect(body.data!.leafCount).toBe(525);
  });

  it('joins the daily Rambam from today: the same chapters as everyone today', async () => {
    // Both cycles already passed their day of two chapters in one (joined_units).
    const three = await join('rambam.3-chapters', 'today');
    expect(three.body.data).toMatchObject({
      studyLevel: 'chapter',
      schedule: { startDate: TODAY, endDate: '2027-01-07' },
    });
    expect((await todayKeys(three.body.data!.id)).keys).toEqual([
      'mishneh-torah.testimony.20',
      'mishneh-torah.testimony.21',
      'mishneh-torah.testimony.22',
    ]);
    const one = await join('rambam.1-chapter', 'today');
    expect(one.body.data).toMatchObject({ schedule: { endDate: '2028-11-15' } });
    expect((await todayKeys(one.body.data!.id)).keys).toEqual(['mishneh-torah.vows.4']);
  });

  it('learns two chapters in one where the daily Rambam does', async () => {
    const { body } = await join('rambam.3-chapters', 'next');
    expect(body.data).toMatchObject({
      schedule: { startDate: '2027-01-08', endDate: '2027-12-12' },
    });
    const day = async (date: string) => {
      const { body: board } = await call<TrackSchedule>(
        'GET',
        `/api/tracks/${body.data!.id}/schedule?from=${date}&to=${date}`,
      );
      const { rows } = await pg.query<{ k: string }>(
        `select catalog_key as k from public.content_units where id = any($1::bigint[])
         order by sort_path`,
        [board.data!.days[0]!.units.map((u) => u.id)],
      );
      return rows.map((r) => r.k.replace('mishneh-torah.', ''));
    };
    expect(await day('2027-03-04')).toEqual([
      'leavened-and-unleavened-bread.8',
      'leavened-and-unleavened-bread.9',
      'shofar-sukkah-and-lulav.1',
      'shofar-sukkah-and-lulav.2',
    ]);
    expect(await day('2027-12-12')).toEqual([
      'kings-and-wars.10',
      'kings-and-wars.11',
      'kings-and-wars.12',
    ]);
  });

  it('joins 929, learned Sunday to Thursday', async () => {
    const { body } = await join('tanakh.929', 'today');
    expect(body.data!.schedule).toMatchObject({ studyDays: [0, 1, 2, 3, 4] });
    expect((await todayKeys(body.data!.id)).keys).toEqual(['tanakh.isaiah.12']);
  });

  it('keeps the content of a cycle', async () => {
    const { body } = await join('mishnah.perek-yomi', 'start');
    const { status } = await call('PUT', `/api/tracks/${body.data!.id}/content`, {
      unitIds: [body.data!.units[0]!.id],
    });
    expect(status).toBe(409);
  });

  it.each([
    ['a cycle with an annual schedule', 'bavli.daf-yomi', { kind: 'annual', hebrewYear: 5787 }],
    ['an annual plan joined as a cycle', 'tanakh.annual', { kind: 'fixed_cycle', join: 'start' }],
    ['an unknown way to join', 'bavli.daf-yomi', { kind: 'fixed_cycle', join: 'later' }],
  ])('refuses %s', async (_name, templateKey, schedule) => {
    const { status } = await call('POST', '/api/tracks', { title: 'x', templateKey, schedule });
    expect(status).toBe(400);
  });

  it('refuses a cycle schedule for content chosen in the catalog', async () => {
    const { rows } = await pg.query<{ id: number }>(
      `select id from public.content_units where catalog_key = 'tanakh.isaiah'`,
    );
    const { status } = await call('POST', '/api/tracks', {
      title: 'x',
      unitIds: [Number(rows[0]!.id)],
      schedule: { kind: 'fixed_cycle', join: 'start' },
    });
    expect(status).toBe(400);
  });
});
