/**
 * GET/PATCH /api/me end-to-end: real app → token verification → withUser (RLS) → PGlite.
 */
import type { PGlite } from '@electric-sql/pglite';
import type { Profile } from '@learning-tracker/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAuth, type TestAuth } from './helpers/auth.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NO_PROFILE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

let pg: PGlite;
let auth: TestAuth;
let server: TestServer;

beforeAll(async () => {
  auth = await createTestAuth();
  const testDb = await createTestDatabase();
  pg = testDb.pg;
  await pg.query(
    `insert into auth.users (id, email, raw_user_meta_data) values
       ($1, 'a@example.com', '{"full_name": "יוסי כהן"}'), ($2, 'b@example.com', '{}')`,
    [USER_A, USER_B],
  );
  server = await startTestServer({ db: testDb.db, verifyToken: auth.verifyToken });
});

afterAll(async () => {
  await server?.close();
  await pg?.close();
});

const bearer = async (userId: string) => ({ Authorization: `Bearer ${await auth.sign(userId)}` });

async function patchMe(body: string, headers: Record<string, string>) {
  const res = await server.request('/api/me', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
  });
  return {
    status: res.status,
    body: (await res.json()) as { data?: Profile; error?: { code: string; message: string } },
  };
}

describe('GET /api/me', () => {
  it('returns the signed-in user profile, never cached', async () => {
    const res = await server.get('/api/me', await bearer(USER_A));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const { data } = (await res.json()) as { data: Profile };
    expect(data).toEqual({
      id: USER_A,
      email: 'user@example.com',
      displayName: 'יוסי כהן',
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
    });
  });

  it('returns each user their own profile', async () => {
    const res = await server.get('/api/me', await bearer(USER_B));
    expect(((await res.json()) as { data: Profile }).data).toMatchObject({
      id: USER_B,
      displayName: 'b',
    });
  });

  it.each([
    ['no header', {}],
    ['not bearer', { Authorization: 'Basic abc' }],
    ['empty bearer', { Authorization: 'Bearer ' }],
    ['garbage', { Authorization: 'Bearer not-a-token' }],
  ])('returns 401 with %s', async (_name, headers) => {
    const res = await server.get('/api/me', headers);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: 'UNAUTHORIZED', message: expect.any(String) },
    });
  });

  it('returns 401 for an expired or foreign token', async () => {
    for (const token of [
      await auth.sign(USER_A, {}, { expiresIn: '-1m' }),
      await auth.signWithForeignKey(USER_A),
    ]) {
      const res = await server.get('/api/me', { Authorization: `Bearer ${token}` });
      expect(res.status).toBe(401);
    }
  });

  it('returns 404 when a valid user has no profile', async () => {
    const res = await server.get('/api/me', await bearer(NO_PROFILE));
    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/me', () => {
  it('renames the signed-in user (trimmed) and only them', async () => {
    const { status, body } = await patchMe(
      JSON.stringify({ displayName: '  יוסי  ' }),
      await bearer(USER_A),
    );
    expect(status).toBe(200);
    expect(body.data).toMatchObject({ id: USER_A, displayName: 'יוסי' });
    const { rows } = await pg.query<{ id: string; display_name: string }>(
      'select id, display_name from public.profiles order by id',
    );
    expect(rows).toEqual([
      { id: USER_A, display_name: 'יוסי' },
      { id: USER_B, display_name: 'b' },
    ]);
  });

  it('accepts exactly 80 characters', async () => {
    const name = 'א'.repeat(80);
    const { status, body } = await patchMe(
      JSON.stringify({ displayName: name }),
      await bearer(USER_B),
    );
    expect(status).toBe(200);
    expect(body.data?.displayName).toBe(name);
  });

  it.each([
    ['blank', { displayName: '   ' }],
    ['too long', { displayName: 'x'.repeat(81) }],
    ['not a string', { displayName: 5 }],
    ['missing', {}],
    ['unknown field', { displayName: 'x', id: USER_B }],
    ['array', ['x']],
  ])('returns 400 for %s', async (_name, payload) => {
    const { status, body } = await patchMe(JSON.stringify(payload), await bearer(USER_A));
    expect(status).toBe(400);
    expect(body.error?.code).toBe('BAD_REQUEST');
  });

  it('returns 400 for invalid JSON and 413 for a huge body', async () => {
    expect((await patchMe('{"displayName": ', await bearer(USER_A))).status).toBe(400);
    const huge = JSON.stringify({ displayName: 'x'.repeat(20_000) });
    expect((await patchMe(huge, await bearer(USER_A))).status).toBe(413);
  });

  it('returns 401 without a token, before validating the body', async () => {
    const { status } = await patchMe('not json', {});
    expect(status).toBe(401);
  });
});
