/**
 * Topics of a book (content_topics): the topics of the Shulchan Aruch's parts, and the topic of
 * every unit of a track.
 */
import type { PGlite } from '@electric-sql/pglite';
import type { ContentTopic, Track, TrackSchedule } from '@learning-tracker/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAuth, type TestAuth } from './helpers/auth.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NOW = new Date('2026-12-27T10:00:00Z');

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

async function idOf(catalogKey: string): Promise<number> {
  const { rows } = await pg.query<{ id: number }>(
    'select id::int as id from public.content_units where catalog_key = $1',
    [catalogKey],
  );
  return rows[0]!.id;
}

const topicsOf = async (catalogKey: string) =>
  call<ContentTopic[]>('GET', `/api/catalog/units/${await idOf(catalogKey)}/topics`);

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

describe('GET /api/catalog/units/:unitId/topics', () => {
  it('returns the topics of a part of the Shulchan Aruch, in order', async () => {
    const { status, body } = await topicsOf('shulchan-arukh.orach-chayim');
    expect(status).toBe(200);
    expect(body.data).toHaveLength(29);
    expect(body.data![0]).toEqual({
      id: expect.any(Number),
      titleHe: 'הלכות הנהגת האדם בבוקר',
      firstUnitId: await idOf('shulchan-arukh.orach-chayim.1'),
      lastUnitId: await idOf('shulchan-arukh.orach-chayim.7'),
    });
    expect(body.data!.find((t) => t.titleHe === 'הלכות שבת')).toMatchObject({
      firstUnitId: await idOf('shulchan-arukh.orach-chayim.242'),
      lastUnitId: await idOf('shulchan-arukh.orach-chayim.344'),
    });
  });

  it('joins the topics that Sefaria divides inside a siman', async () => {
    const yorehDeah = (await topicsOf('shulchan-arukh.yoreh-deah')).body.data!;
    expect(yorehDeah).toHaveLength(60);
    expect(yorehDeah.find((t) => t.titleHe === 'הלכות כלאי זרעים וכלאי בהמה')).toMatchObject({
      firstUnitId: await idOf('shulchan-arukh.yoreh-deah.297'),
      lastUnitId: await idOf('shulchan-arukh.yoreh-deah.297'),
    });
    // The last topic ends at the last siman, 403.
    expect(yorehDeah.at(-1)).toMatchObject({
      titleHe: 'הלכות אבילות',
      lastUnitId: await idOf('shulchan-arukh.yoreh-deah.403'),
    });
    const choshenMishpat = (await topicsOf('shulchan-arukh.choshen-mishpat')).body.data!;
    expect(choshenMishpat.map((t) => t.titleHe)).toContain('הלכות חלוקת שותפות ומצרנות');
  });

  it('returns no topics for a book without them, and 404 for an unknown unit', async () => {
    expect((await topicsOf('tanakh.genesis')).body.data).toEqual([]);
    expect((await call('GET', '/api/catalog/units/999999999/topics')).status).toBe(404);
  });
});

describe('the topic of a unit of a track', () => {
  it('is given for every se’if and siman of the Shulchan Aruch, null elsewhere', async () => {
    const created = await call<Track>('POST', '/api/tracks', {
      title: 'שבת',
      unitIds: [
        await idOf('shulchan-arukh.orach-chayim.241'),
        await idOf('shulchan-arukh.orach-chayim.242'),
        await idOf('tanakh.ruth.1'),
      ],
      schedule: { kind: 'custom', startDate: '2026-12-27', endDate: '2026-12-29' },
    });
    expect(created.status).toBe(201);
    const { body } = await call<TrackSchedule>(
      'GET',
      `/api/tracks/${created.body.data!.id}/schedule`,
    );
    const units = body.data!.days.flatMap((d) => d.units);
    const topics = [...new Set(units.map((u) => u.topicTitleHe))];
    expect(topics).toEqual(['הלכות שאר ברכות', 'הלכות שבת', null]);
  });
});
