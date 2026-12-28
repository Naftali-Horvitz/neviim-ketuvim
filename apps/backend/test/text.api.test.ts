/**
 * The reading screen's text (docs/design/reading-screen.md): which passages a unit opens, the
 * memory cache, fetching ahead, and the errors. Sefaria is replaced by a fake client.
 */
import type { PGlite } from '@electric-sql/pglite';
import type { ContentUnit, UnitText } from '@learning-tracker/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTextRepository } from '../src/repositories/textRepository.ts';
import {
  TextSourceError,
  type SefariaClient,
  type SefariaText,
} from '../src/services/sefariaClient.ts';
import { createTextService } from '../src/services/textService.ts';
import type { Db } from '../src/types/db.ts';
import { createTestAuth, type TestAuth } from './helpers/auth.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

/** A fake Sefaria: `n` segments for every reference, and a record of what was asked. */
function fakeSefaria() {
  const calls: { ref: string; versions: readonly string[] }[] = [];
  const state = {
    calls,
    segmentsOf: (ref: string): number => (ref.startsWith('Mishnah Berakhot 1') ? 5 : 3),
    result: 'text' as 'text' | 'none' | 'fail',
    /** Resolves pending fetches when set (to test fetches running at the same time). */
    gate: null as Promise<void> | null,
  };
  const client: SefariaClient = {
    async fetchText(ref, versions): Promise<SefariaText | null> {
      calls.push({ ref, versions });
      if (state.gate) await state.gate;
      if (state.result === 'fail') throw new TextSourceError('down');
      if (state.result === 'none') return null;
      return {
        versionTitle: versions[0]!,
        license: 'Public Domain',
        versionSource: 'https://example.org/source',
        segments: Array.from({ length: state.segmentsOf(ref) }, (_, i) => `${ref} #${i + 1}`),
      };
    },
  };
  return { client, state };
}

let pg: PGlite;
let db: Db;
let auth: TestAuth;
let server: TestServer;
let sefaria: ReturnType<typeof fakeSefaria>;

async function idOf(catalogKey: string): Promise<number> {
  const { rows } = await pg.query<{ id: number }>(
    'select id::int as id from public.content_units where catalog_key = $1',
    [catalogKey],
  );
  if (!rows[0]) throw new Error(`No unit ${catalogKey}`);
  return rows[0].id;
}

type Body<T> = { data?: T; error?: { code: string; message: string } };

async function textOf(catalogKey: string, signedIn = true) {
  const headers: Record<string, string> = signedIn
    ? { Authorization: `Bearer ${await auth.sign(USER)}` }
    : {};
  const res = await server.get(`/api/catalog/units/${await idOf(catalogKey)}/text`, headers);
  return {
    status: res.status,
    cache: res.headers.get('cache-control'),
    body: (await res.json()) as Body<UnitText>,
  };
}

beforeAll(async () => {
  auth = await createTestAuth();
  const testDb = await createTestDatabase();
  pg = testDb.pg;
  db = testDb.db;
  await pg.query(`insert into auth.users (id, email) values ($1, 'a@x')`, [USER]);
  sefaria = fakeSefaria();
  server = await startTestServer({ db, verifyToken: auth.verifyToken, sefaria: sefaria.client });
});

afterAll(async () => {
  await server?.close();
  await pg?.close();
});

beforeEach(() => {
  sefaria.state.result = 'text';
  sefaria.state.gate = null;
});

describe('GET /api/catalog/units/:unitId/text', () => {
  it('asks for a signed-in user (R-4)', async () => {
    const { status } = await textOf('mishnah.berakhot.1', false);
    expect(status).toBe(401);
  });

  it('opens a mishnah inside its chapter, matching every mishnah to its paragraph', async () => {
    const { status, cache, body } = await textOf('mishnah.berakhot.1.3');
    expect(status).toBe(200);
    expect(cache).toBe('private, max-age=3600');
    const text = body.data!;
    expect(text.focusUnitId).toBe(await idOf('mishnah.berakhot.1.3'));
    expect(text.passages).toHaveLength(1);
    const [chapter] = text.passages;
    expect(chapter).toMatchObject({
      unitId: await idOf('mishnah.berakhot.1'),
      titleHe: 'ברכות א׳',
      sefariaUrl: 'https://www.sefaria.org/Mishnah_Berakhot.1',
      version: {
        title: 'Mishnah, ed. Romm, Vilna 1913',
        license: 'Public Domain',
        sourceUrl: 'https://example.org/source',
      },
      prevUnitId: null,
      nextUnitId: await idOf('mishnah.berakhot.2'),
    });
    expect(chapter!.segments[2]).toEqual({
      unitId: await idOf('mishnah.berakhot.1.3'),
      labelHe: 'ג׳',
      text: 'Mishnah Berakhot 1 #3',
    });
    expect(sefaria.state.calls.map((c) => c.ref)).not.toContain('Mishnah Berakhot 1:3');
  });

  it('opens a passage itself: a Tanakh chapter with numbered verses', async () => {
    const { body } = await textOf('tanakh.genesis.1');
    const [chapter] = body.data!.passages;
    expect(body.data!.focusUnitId).toBeNull();
    expect(chapter!.segments.map((s) => s.labelHe)).toEqual(['א׳', 'ב׳', 'ג׳']);
    expect(chapter!.segments.every((s) => s.unitId === null)).toBe(true);
    expect(chapter!.version.title).toBe("Tanach with Ta'amei Hamikra");
  });

  it('opens a daf as its two amudim, without labels', async () => {
    const { body } = await textOf('bavli.berakhot.3');
    const passages = body.data!.passages;
    expect(passages.map((p) => p.titleHe)).toEqual(['ברכות ג׳ ע״א', 'ברכות ג׳ ע״ב']);
    expect(passages[0]!.segments[0]!.labelHe).toBeNull();
    expect(passages[0]!.prevUnitId).toBe(await idOf('bavli.berakhot.2b'));
    expect(passages[1]!.nextUnitId).toBe(await idOf('bavli.berakhot.4a'));
  });

  it('reads on across books, and skips units without a reference', async () => {
    // The last chapter of Berakhot is followed by the first chapter of Peah.
    const last = await textOf('mishnah.berakhot.9');
    expect(last.body.data!.passages[0]!.nextUnitId).toBe(await idOf('mishnah.peah.1'));
    // Pesachim's last amud is followed by Yoma: Shekalim has no Bavli text.
    const { rows } = await pg.query<{ key: string }>(
      `select catalog_key as key from public.content_units
       where catalog_key like 'bavli.pesachim.%' and is_leaf
       order by sort_path desc limit 1`,
    );
    const pesachim = await textOf(rows[0]!.key);
    expect(pesachim.body.data!.passages[0]!.nextUnitId).toBe(await idOf('bavli.yoma.2a'));
    // Sefaria has no Me'ilah 22b: the tractate's last passage is 22a, and 22b is not readable.
    const meilah = await textOf('bavli.meilah.22');
    expect(meilah.body.data!.passages.map((p) => p.titleHe)).toEqual(['מעילה כ״ב ע״א']);
    expect(meilah.body.data!.passages[0]!.nextUnitId).not.toBe(await idOf('bavli.meilah.22b'));
  });

  it('opens a part of the Mishneh Torah introduction as one passage of its mitzvot', async () => {
    const { body } = await textOf('mishneh-torah.positive-mitzvot.1.3');
    expect(body.data!.passages[0]!.unitId).toBe(await idOf('mishneh-torah.positive-mitzvot.1'));
    // The part is fetched as one range of mitzvot (then its neighbour, ahead).
    expect(sefaria.state.calls.map((c) => c.ref)).toContain('Mishneh Torah, Positive Mitzvot 1-83');
  });

  it('asks for every edition of the Shulchan Aruch, in order of preference', async () => {
    await textOf('shulchan-arukh.yoreh-deah.1');
    const call = sefaria.state.calls.find((c) => c.ref === "Shulchan Arukh, Yoreh De'ah 1");
    expect(call?.versions).toHaveLength(4);
  });

  it('refuses a unit that is too long to read at once', async () => {
    const { status, body } = await textOf('mishnah.berakhot');
    expect(status).toBe(422);
    expect(body.error?.code).toBe('TEXT_TOO_LONG');
  });

  it('has no text for a unit without a reference, or without an allowed version', async () => {
    const shekalim = await textOf('bavli.shekalim.2a');
    expect(shekalim.status).toBe(404);
    expect(shekalim.body.error?.code).toBe('TEXT_UNAVAILABLE');

    sefaria.state.result = 'none';
    const none = await textOf('tanakh.exodus.40');
    expect(none.status).toBe(404);
    expect(none.body.error?.code).toBe('TEXT_UNAVAILABLE');
  });

  it('answers 502 when Sefaria fails, and 404 for an unknown unit', async () => {
    sefaria.state.result = 'fail';
    const failed = await textOf('tanakh.exodus.39');
    expect(failed.status).toBe(502);
    expect(failed.body.error?.code).toBe('TEXT_SOURCE_FAILED');

    const res = await server.get('/api/catalog/units/999999999/text', {
      Authorization: `Bearer ${await auth.sign(USER)}`,
    });
    expect(res.status).toBe(404);
  });

  it('marks readable units in the catalog', async () => {
    const units = async (key: string) => {
      const res = await server.get(`/api/catalog/units/${await idOf(key)}/children`);
      return ((await res.json()) as Body<ContentUnit[]>).data!;
    };
    expect((await units('mishnah.berakhot')).every((u) => u.readable)).toBe(true);
    const tractates = await units('bavli.seder-moed');
    expect(tractates.find((u) => u.catalogKey === 'bavli.shekalim')?.readable).toBe(false);
    expect(tractates.find((u) => u.catalogKey === 'bavli.shabbat')?.readable).toBe(true);
  });
});

describe('the memory cache and fetching ahead', () => {
  const service = () => {
    const fake = fakeSefaria();
    return { fake, text: createTextService(createTextRepository(db), fake.client) };
  };

  it('fetches a passage once, and its neighbours ahead', async () => {
    const { fake, text } = service();
    await text.getUnitText(await idOf('mishnah.berakhot.2.1'));
    await text.idle();
    expect(fake.state.calls.map((c) => c.ref)).toEqual([
      'Mishnah Berakhot 2',
      'Mishnah Berakhot 1',
      'Mishnah Berakhot 3',
    ]);
    // The chapter and its neighbours are in memory: reading on fetches only the next one ahead.
    await text.getUnitText(await idOf('mishnah.berakhot.3'));
    await text.idle();
    expect(fake.state.calls.map((c) => c.ref).slice(3)).toEqual(['Mishnah Berakhot 4']);
  });

  it('makes one fetch for requests at the same time', async () => {
    const { fake, text } = service();
    let open!: () => void;
    fake.state.gate = new Promise((resolve) => (open = resolve));
    const id = await idOf('tanakh.psalms.23');
    const both = Promise.all([text.getUnitText(id), text.getUnitText(id)]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    open();
    await both;
    await text.idle();
    expect(fake.state.calls.filter((c) => c.ref === 'Psalms 23')).toHaveLength(1);
  });

  it('fetches again after the cache time', async () => {
    const fake = fakeSefaria();
    let time = 0;
    const text = createTextService(createTextRepository(db), fake.client, {
      now: () => time,
      cacheTtlMs: 1000,
    });
    const id = await idOf('tanakh.psalms.1');
    const count = () => fake.state.calls.filter((c) => c.ref === 'Psalms 1').length;
    await text.getUnitText(id);
    await text.idle();
    time = 500;
    await text.getUnitText(id);
    expect(count()).toBe(1);
    time = 2000;
    await text.getUnitText(id);
    await text.idle();
    expect(count()).toBe(2);
  });

  it('forgets the least recently used passages when the memory is full', async () => {
    const fake = fakeSefaria();
    const text = createTextService(createTextRepository(db), fake.client, { cacheSize: 1 });
    const id = await idOf('tanakh.psalms.1');
    await text.getUnitText(id);
    await text.idle(); // Psalms 2, fetched ahead, takes the only place.
    await text.getUnitText(id);
    await text.idle();
    expect(fake.state.calls.filter((c) => c.ref === 'Psalms 1')).toHaveLength(2);
  });
});
