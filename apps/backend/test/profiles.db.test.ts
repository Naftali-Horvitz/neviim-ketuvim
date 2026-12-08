/**
 * profiles: created on sign-up by a trigger on auth.users; RLS limits each user to their own row.
 */
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asUser, createTestDatabase } from './helpers/testDb.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

let pg: PGlite;

/** Simulates a Supabase sign-up (the auth service inserts into auth.users). */
const signUp = (id: string, email: string | null, meta: object = {}) =>
  pg.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [
    id,
    email,
    JSON.stringify(meta),
  ]);

const nameOf = async (id: string) =>
  (
    await pg.query<{ display_name: string }>(
      'select display_name from public.profiles where id = $1',
      [id],
    )
  ).rows[0]?.display_name;

beforeAll(async () => {
  pg = (await createTestDatabase()).pg;
  await signUp(USER_A, 'yossi@example.com', { full_name: 'יוסי כהן', name: 'Yossi' });
  await signUp(USER_B, 'dina@example.com');
});

afterAll(async () => {
  await pg?.close();
});

describe('profile creation on sign-up', () => {
  it('uses the Google full name', async () => {
    expect(await nameOf(USER_A)).toBe('יוסי כהן');
  });

  it('falls back to name, then the e-mail local part, then a default', async () => {
    const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
    await signUp(ids[0]!, 'x@example.com', { full_name: '  ', name: 'Dan' });
    await signUp(ids[1]!, null);
    expect(await nameOf(ids[0]!)).toBe('Dan');
    expect(await nameOf(USER_B)).toBe('dina');
    expect(await nameOf(ids[1]!)).toBe('משתמש');
  });

  it('truncates a long name to 80 characters', async () => {
    const id = '33333333-3333-4333-8333-333333333333';
    await signUp(id, 'long@example.com', { full_name: 'א'.repeat(200) });
    expect(await nameOf(id)).toHaveLength(80);
  });

  it('deletes the profile with the user', async () => {
    const id = '44444444-4444-4444-8444-444444444444';
    await signUp(id, 'gone@example.com');
    await pg.query('delete from auth.users where id = $1', [id]);
    expect(await nameOf(id)).toBeUndefined();
  });

  it('rejects a blank or too long display name', async () => {
    await expect(
      pg.query(`update public.profiles set display_name = ' ' where id = $1`, [USER_A]),
    ).rejects.toThrow(/profiles_display_name_length/);
    await expect(
      pg.query(`update public.profiles set display_name = $2 where id = $1`, [
        USER_A,
        'x'.repeat(81),
      ]),
    ).rejects.toThrow(/profiles_display_name_length/);
  });
});

describe('row level security', () => {
  it('a user reads only their own profile', async () => {
    const rows = await asUser(pg, USER_A, async () =>
      (await pg.query<{ id: string }>('select id from public.profiles')).rows.map((r) => r.id),
    );
    expect(rows).toEqual([USER_A]);
  });

  it('a user renames their own profile but not another', async () => {
    await asUser(pg, USER_A, async () => {
      const own = await pg.query(`update public.profiles set display_name = 'יוסי' where id = $1`, [
        USER_A,
      ]);
      const other = await pg.query(`update public.profiles set display_name = 'x' where id = $1`, [
        USER_B,
      ]);
      expect(own.affectedRows).toBe(1);
      expect(other.affectedRows).toBe(0);
    });
    expect(await nameOf(USER_A)).toBe('יוסי');
    expect(await nameOf(USER_B)).toBe('dina');
  });

  it('a user cannot change the id, insert or delete profiles', async () => {
    await asUser(pg, USER_A, async () => {
      await expect(
        pg.query(`update public.profiles set id = $2 where id = $1`, [USER_A, USER_B]),
      ).rejects.toThrow(/permission denied/);
      await expect(
        pg.query(`insert into public.profiles (id, display_name) values ($1, 'x')`, [USER_B]),
      ).rejects.toThrow(/permission denied/);
      await expect(pg.query('delete from public.profiles where id = $1', [USER_A])).rejects.toThrow(
        /permission denied/,
      );
    });
  });

  it('anon cannot read profiles or call the trigger functions', async () => {
    await asUser(pg, null, async () => {
      await expect(pg.query('select * from public.profiles')).rejects.toThrow(/permission denied/);
      await expect(pg.query(`select public.profile_display_name('{}', 'a@b.c')`)).rejects.toThrow(
        /permission denied/,
      );
    });
  });
});
