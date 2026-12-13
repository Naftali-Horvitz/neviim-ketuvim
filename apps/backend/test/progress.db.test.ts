/**
 * progress: Row Level Security and cascades, directly in the database.
 */
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asUser, createTestDatabase } from './helpers/testDb.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

let pg: PGlite;
let track: string;
let chapter: number;

const count = async (where = '') =>
  (await pg.query<{ n: number }>(`select count(*)::int as n from public.progress ${where}`))
    .rows[0]!.n;

beforeAll(async () => {
  pg = (await createTestDatabase()).pg;
  await pg.query(`insert into auth.users (id, email) values ($1, 'a@x'), ($2, 'b@x')`, [
    USER_A,
    USER_B,
  ]);
  chapter = (
    await pg.query<{ id: number }>(
      `select id::int as id from public.content_units where catalog_key = 'tanakh.psalms.1'`,
    )
  ).rows[0]!.id;
  track = (
    await pg.query<{ id: string }>(
      `insert into public.tracks (owner_id, title, schedule_kind) values ($1, 'x', 'none') returning id`,
      [USER_A],
    )
  ).rows[0]!.id;
  await asUser(pg, USER_A, () =>
    pg.query(`insert into public.progress (track_id, owner_id, unit_id) values ($1, $2, $3)`, [
      track,
      USER_A,
      chapter,
    ]),
  );
});

afterAll(async () => {
  await pg?.close();
});

describe('progress RLS', () => {
  it('lets the owner read their progress, with the time it was marked', async () => {
    const rows = await asUser(
      pg,
      USER_A,
      async () =>
        (
          await pg.query<{ round: number; completed_at: Date }>(
            'select round, completed_at from public.progress',
          )
        ).rows,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.round).toBe(1);
    expect(rows[0]!.completed_at).toBeInstanceOf(Date);
  });

  it('hides progress from other users and from anon', async () => {
    expect(await asUser(pg, USER_B, () => count())).toBe(0);
    await expect(asUser(pg, null, () => count())).rejects.toThrow(/permission denied/);
  });

  it('does not let another user record or remove progress on the track', async () => {
    await expect(
      asUser(pg, USER_B, () =>
        pg.query(`insert into public.progress (track_id, owner_id, unit_id) values ($1, $2, $3)`, [
          track,
          USER_B,
          chapter,
        ]),
      ),
    ).rejects.toThrow();
    await asUser(pg, USER_B, () => pg.query('delete from public.progress'));
    expect(await count()).toBe(1);
  });

  it('does not allow updates (progress is marked or removed, never edited)', async () => {
    await expect(
      asUser(pg, USER_A, () => pg.query(`update public.progress set round = 2`)),
    ).rejects.toThrow(/permission denied/);
  });

  it('is deleted with the track', async () => {
    await pg.query('delete from public.tracks where id = $1', [track]);
    expect(await count()).toBe(0);
  });
});
