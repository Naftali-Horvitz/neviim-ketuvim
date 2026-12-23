/**
 * Counting level (H3): a track counts the units of its level, not always the leaves.
 * A small Talmud-like collection (tractate → daf → amud) counted by dafim, next to the real Tanakh.
 */
import type { PGlite } from '@electric-sql/pglite';
import type {
  ContentUnit,
  ProgressChange,
  Track,
  TrackSchedule,
  UnitProgress,
} from '@learning-tracker/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAuth, type TestAuth } from './helpers/auth.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NOW = new Date('2026-12-03T10:00:00Z');

let pg: PGlite;
let auth: TestAuth;
let server: TestServer;
const unit: Record<string, number> = {};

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

const schedule = { kind: 'custom', startDate: '2026-12-03', endDate: '2026-12-04' };

beforeAll(async () => {
  auth = await createTestAuth();
  const testDb = await createTestDatabase();
  pg = testDb.pg;
  await pg.query(`insert into auth.users (id, email) values ($1, 'a@x')`, [USER]);
  // testshas → berakhot → dafim 2, 3 → amudim 2a, 2b, 3a, 3b. Counted by daf.
  await pg.exec(`
    insert into public.content_units (catalog_key, unit_type, title_he, position, count_level)
      values ('testshas', 'collection', 'ש״ס לבדיקה', 99, 'daf');
    insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position)
      select 'testshas.berakhot', id, 'tractate', 'ברכות', 1 from public.content_units where catalog_key = 'testshas';
    insert into public.content_units (catalog_key, parent_id, unit_type, title_he, number, position)
      select 'testshas.berakhot.' || d, id, 'daf', 'ברכות ' || d, d, d - 1
      from public.content_units, generate_series(2, 3) d where catalog_key = 'testshas.berakhot';
    insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position)
      select catalog_key || s, id, 'amud', title_he || s, case s when 'a' then 1 else 2 end
      from public.content_units, unnest(array['a', 'b']) s where catalog_key like 'testshas.berakhot.%';
  `);
  const { rows } = await pg.query<{ key: string; id: number }>(
    `select catalog_key as key, id::int as id from public.content_units
     where catalog_key like 'testshas%' or catalog_key in ('tanakh.psalms', 'mishnah.berakhot')`,
  );
  for (const r of rows) unit[r.key] = r.id;
  server = await startTestServer({ db: testDb.db, verifyToken: auth.verifyToken, now: () => NOW });
});

afterAll(async () => {
  await server?.close();
  await pg?.close();
});

describe('the catalog', () => {
  it("counts a unit at its collection's level", async () => {
    const res = await server.request(`/api/catalog/units/${unit['testshas.berakhot']}`, {});
    const { data } = (await res.json()) as Body<ContentUnit>;
    expect(data).toMatchObject({ leafCount: 2, leafType: 'daf' });
  });
});

describe('a track counted by daf', () => {
  let id: string;

  it("defaults to the collection's level", async () => {
    const { status, body } = await call<Track>('POST', '/api/tracks', {
      title: 'ברכות',
      unitIds: [unit['testshas.berakhot']],
      schedule,
    });
    expect(status).toBe(201);
    expect(body.data).toMatchObject({ studyLevel: 'daf', leafCount: 2, leafType: 'daf' });
    id = body.data!.id;
  });

  it('has a daf a day, and marking a day marks the daf itself', async () => {
    const board = (await call<TrackSchedule>('GET', `/api/tracks/${id}/schedule`)).body.data!;
    expect(board.days.map((d) => d.units.map((u) => u.titleHe))).toEqual([
      ['ברכות 2'],
      ['ברכות 3'],
    ]);
    const { body } = await call<ProgressChange>('PUT', `/api/tracks/${id}/days/2026-12-03`);
    expect(body.data).toMatchObject({ completedCount: 1, day: { completedCount: 1 } });
    const { rows } = await pg.query<{ id: number }>(
      `select unit_id::int as id from public.progress where track_id = $1`,
      [id],
    );
    expect(rows).toEqual([{ id: unit['testshas.berakhot.2'] }]);
  });

  it('shows the progress on the tractate by daf', async () => {
    const { body } = await call<UnitProgress[]>(
      'GET',
      `/api/catalog/units/${unit['testshas.berakhot']}/progress`,
    );
    expect(body.data).toEqual([
      {
        trackId: id,
        title: 'ברכות',
        leafCount: 2,
        completedCount: 1,
        completedUnitIds: [unit['testshas.berakhot.2']],
      },
    ]);
  });

  it('refuses content without dafim (a single amud)', async () => {
    const { status } = await call('PUT', `/api/tracks/${id}/content`, {
      unitIds: [unit['testshas.berakhot.2a']],
    });
    expect(status).toBe(400);
  });
});

describe('choosing the level', () => {
  it('counts by amud when asked', async () => {
    const { body } = await call<Track>('POST', '/api/tracks', {
      title: 'עמוד יומי',
      unitIds: [unit['testshas.berakhot']],
      schedule,
      studyLevel: 'amud',
    });
    expect(body.data).toMatchObject({ studyLevel: 'amud', leafCount: 4, leafType: 'amud' });
  });

  it('refuses a level the content does not have', async () => {
    for (const studyLevel of ['mishnah', 'Daf', 'no such type']) {
      const { status } = await call('POST', '/api/tracks', {
        title: 'x',
        unitIds: [unit['testshas.berakhot']],
        schedule,
        studyLevel,
      });
      expect(status).toBe(400);
    }
  });

  it('refuses a unit below the default level', async () => {
    const { status } = await call('POST', '/api/tracks', {
      title: 'x',
      unitIds: [unit['testshas.berakhot.2a']],
      schedule,
    });
    expect(status).toBe(400);
  });

  it('keeps counting the leaves of content without a level (the Tanakh)', async () => {
    const { body } = await call<Track>('POST', '/api/tracks', {
      title: 'תהילים',
      unitIds: [unit['tanakh.psalms']],
      schedule,
    });
    expect(body.data).toMatchObject({ studyLevel: null, leafCount: 150, leafType: 'chapter' });
  });

  it('counts the leaves when the collections are counted differently', async () => {
    const { body } = await call<Track>('POST', '/api/tracks', {
      title: 'תהילים וברכות',
      unitIds: [unit['tanakh.psalms'], unit['testshas.berakhot']],
      schedule,
    });
    // Different collection levels: the leaves (150 chapters + 4 amudim).
    expect(body.data).toMatchObject({ studyLevel: null, leafCount: 154, leafType: null });
  });
});

describe('the Mishnah', () => {
  it('counts mishnayot by default, and chapters when asked (Perek Yomi)', async () => {
    const mishnayot = await call<Track>('POST', '/api/tracks', {
      title: 'ברכות',
      unitIds: [unit['mishnah.berakhot']],
      schedule,
    });
    expect(mishnayot.body.data).toMatchObject({
      studyLevel: null,
      leafCount: 57,
      leafType: 'mishnah',
    });
    const chapters = await call<Track>('POST', '/api/tracks', {
      title: 'ברכות פרק ליום',
      unitIds: [unit['mishnah.berakhot']],
      schedule,
      studyLevel: 'chapter',
    });
    expect(chapters.body.data).toMatchObject({ studyLevel: 'chapter', leafCount: 9 });
    const board = (
      await call<TrackSchedule>('GET', `/api/tracks/${chapters.body.data!.id}/schedule`)
    ).body.data!;
    expect(board.days[0]!.units.map((u) => u.titleHe)).toEqual([
      'ברכות א׳',
      'ברכות ב׳',
      'ברכות ג׳',
      'ברכות ד׳',
      'ברכות ה׳',
    ]);
  });
});
