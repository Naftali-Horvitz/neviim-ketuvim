/** The local Supabase emulation used by all database tests behaves like Supabase. */
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asUser, createTestDatabase } from './helpers/testDb.ts';

const USER = '11111111-1111-4111-8111-111111111111';
let pg: PGlite;

beforeAll(async () => {
  pg = (await createTestDatabase()).pg;
});
afterAll(async () => {
  await pg?.close();
});

const whoAmI = async () =>
  (
    await pg.query<{ uid: string | null; role: string }>(
      'select auth.uid() as uid, current_user as role',
    )
  ).rows[0];

describe('Supabase emulation', () => {
  it('auth.uid() returns the JWT subject of an authenticated user', async () => {
    expect(await asUser(pg, USER, whoAmI)).toEqual({ uid: USER, role: 'authenticated' });
  });

  it('auth.uid() is null for anon', async () => {
    expect(await asUser(pg, null, whoAmI)).toEqual({ uid: null, role: 'anon' });
  });

  it('restores the original role and claims afterwards', async () => {
    await asUser(pg, USER, whoAmI);
    expect((await whoAmI())?.uid).toBeNull();
    expect((await whoAmI())?.role).not.toMatch(/^(anon|authenticated)$/);
  });
});
