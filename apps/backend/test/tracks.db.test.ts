/**
 * tracks, track_items and templates: privileges and Row Level Security, directly in the database.
 */
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asUser, createTestDatabase } from './helpers/testDb.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

let pg: PGlite;
let trackA: string;
let tehillim: number;

const count = async (sql: string, params: unknown[] = []) =>
  Number(
    (await pg.query<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).rows[0]!.n,
  );

beforeAll(async () => {
  pg = (await createTestDatabase()).pg;
  await pg.query(`insert into auth.users (id, email) values ($1, 'a@x'), ($2, 'b@x')`, [
    USER_A,
    USER_B,
  ]);
  tehillim = (
    await pg.query<{ id: number }>(
      `select id::int as id from public.content_units where catalog_key = 'tanakh.psalms'`,
    )
  ).rows[0]!.id;
  trackA = await asUser(pg, USER_A, async () => {
    const { rows } = await pg.query<{ id: string }>(
      `insert into public.tracks (owner_id, title, schedule_kind) values ($1, 'תהילים', 'none') returning id`,
      [USER_A],
    );
    await pg.query(
      `insert into public.track_items (track_id, owner_id, unit_id, position) values ($1, $2, $3, 1)`,
      [rows[0]!.id, USER_A, tehillim],
    );
    return rows[0]!.id;
  });
});

afterAll(async () => {
  await pg?.close();
});

describe('templates', () => {
  it('are seeded with their content', async () => {
    const { rows } = await pg.query<{ catalog_key: string; units: string[] }>(
      `select t.catalog_key, array_agg(u.catalog_key order by i.position) as units
       from public.track_templates t
       join public.track_template_items i on i.template_id = t.id
       join public.content_units u on u.id = i.unit_id
       group by t.catalog_key, t.position order by t.position`,
    );
    expect(rows).toEqual([
      { catalog_key: 'tanakh.annual', units: ['tanakh'] },
      { catalog_key: 'tanakh.neviim-ketuvim.annual', units: ['tanakh.neviim', 'tanakh.ketuvim'] },
      { catalog_key: 'bavli.daf-yomi', units: ['bavli'] },
      { catalog_key: 'mishnah.mishnah-yomit', units: ['mishnah'] },
      { catalog_key: 'mishnah.perek-yomi', units: ['mishnah'] },
      { catalog_key: 'tanakh.929', units: ['tanakh'] },
      { catalog_key: 'tanakh.nach-yomi', units: ['tanakh.neviim', 'tanakh.ketuvim'] },
      { catalog_key: 'rambam.3-chapters', units: ['mishneh-torah'] },
      { catalog_key: 'rambam.1-chapter', units: ['mishneh-torah'] },
    ]);
  });

  it('are readable by everyone and writable by no API role', async () => {
    expect(await asUser(pg, null, () => count('public.track_templates'))).toBe(9);
    expect(await asUser(pg, USER_A, () => count('public.track_template_items'))).toBe(11);
    await expect(
      asUser(pg, USER_A, () =>
        pg.query(`insert into public.track_templates (catalog_key, title_he, schedule_kind, position)
                  values ('x', 'x', 'none', 9)`),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe('tracks RLS', () => {
  it('lets the owner read the track and its items', async () => {
    expect(await asUser(pg, USER_A, () => count('public.tracks'))).toBe(1);
    expect(await asUser(pg, USER_A, () => count('public.track_items'))).toBe(1);
  });

  it('hides tracks from other users and from anon', async () => {
    expect(await asUser(pg, USER_B, () => count('public.tracks'))).toBe(0);
    expect(await asUser(pg, USER_B, () => count('public.track_items'))).toBe(0);
    await expect(asUser(pg, null, () => count('public.tracks'))).rejects.toThrow(
      /permission denied/,
    );
  });

  it('does not let a user create a track for someone else', async () => {
    await expect(
      asUser(pg, USER_B, () =>
        pg.query(
          `insert into public.tracks (owner_id, title, schedule_kind) values ($1, 'x', 'none')`,
          [USER_A],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("does not let a user add items to someone else's track", async () => {
    await expect(
      asUser(pg, USER_B, () =>
        pg.query(
          `insert into public.track_items (track_id, owner_id, unit_id, position) values ($1, $2, $3, 2)`,
          [trackA, USER_B, tehillim],
        ),
      ),
    ).rejects.toThrow();
  });

  it('does not let other users rename or delete the track', async () => {
    await asUser(pg, USER_B, async () => {
      await pg.query(`update public.tracks set title = 'x' where id = $1`, [trackA]);
      await pg.query(`delete from public.tracks where id = $1`, [trackA]);
    });
    const { rows } = await pg.query<{ title: string }>(
      `select title from public.tracks where id = $1`,
      [trackA],
    );
    expect(rows).toEqual([{ title: 'תהילים' }]);
  });

  it('allows the owner to change only the title', async () => {
    await expect(
      asUser(pg, USER_A, () =>
        pg.query(`update public.tracks set owner_id = $2 where id = $1`, [trackA, USER_B]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('accepts only valid study days, and only for custom dates', async () => {
    const insert = (kind: string, days: string) =>
      pg.query(
        `insert into public.tracks (owner_id, title, schedule_kind, start_date, end_date, study_days)
         values ($1, 'x', $2, '2026-12-01', '2026-12-31', $3::smallint[])`,
        [USER_A, kind, days],
      );
    for (const days of ['{}', '{7}', '{-1,2}', '{1,null}']) {
      await expect(insert('custom', days)).rejects.toThrow(/tracks_study_days_valid/);
    }
    await expect(insert('annual', '{0,1}')).rejects.toThrow(/tracks_study_days_custom_only/);
  });

  it('rejects dates that do not match the schedule kind', async () => {
    await expect(
      pg.query(
        `insert into public.tracks (owner_id, title, schedule_kind, start_date, end_date)
         values ($1, 'x', 'custom', '2026-12-05', '2026-12-01')`,
        [USER_A],
      ),
    ).rejects.toThrow(/tracks_dates_order/);
    await expect(
      pg.query(
        `insert into public.tracks (owner_id, title, schedule_kind) values ($1, 'x', 'annual')`,
        [USER_A],
      ),
    ).rejects.toThrow(/tracks_dates_match_kind/);
  });

  it('deletes the items with the track', async () => {
    await asUser(pg, USER_A, () => pg.query(`delete from public.tracks where id = $1`, [trackA]));
    expect(await count('public.track_items where track_id = $1', [trackA])).toBe(0);
  });
});
