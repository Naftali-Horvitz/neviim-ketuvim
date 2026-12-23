/**
 * Access-token verification and running queries as the user (withUser → RLS).
 */
import type { PGlite } from '@electric-sql/pglite';
import { errors, SignJWT, type JWTVerifyGetKey } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readAsUser, withUser } from '../src/auth/withUser.ts';
import { createTokenVerifier, type AuthUser } from '../src/auth/verifyToken.ts';
import type { Db } from '../src/types/db.ts';
import { HttpError } from '../src/types/errors.ts';
import { createTestAuth, TEST_ISSUER, type TestAuth } from './helpers/auth.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

let auth: TestAuth;
let pg: PGlite;
let db: Db;

beforeAll(async () => {
  auth = await createTestAuth();
  ({ pg, db } = await createTestDatabase());
  await pg.exec(`insert into auth.users (id, email) values
    ('${USER_A}', 'a@example.com'), ('${USER_B}', 'b@example.com')`);
});

afterAll(async () => {
  await pg?.close();
});

const rejectsWith401 = async (token: string) => {
  const err = await auth.verifyToken(token).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(HttpError);
  expect(err).toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
};

describe('verifyToken', () => {
  it('accepts a valid token and returns the user', async () => {
    const user = await auth.verifyToken(await auth.sign(USER_A));
    expect(user).toMatchObject({ id: USER_A, email: 'user@example.com' });
    expect(user.claims).toMatchObject({ sub: USER_A, role: 'authenticated', iss: TEST_ISSUER });
  });

  it('rejects an expired token', async () => {
    await rejectsWith401(await auth.sign(USER_A, {}, { expiresIn: '-1m' }));
  });

  it('rejects a token signed with another key', async () => {
    await rejectsWith401(await auth.signWithForeignKey(USER_A));
  });

  it('rejects wrong issuer, audience, role, anonymous users and non-uuid subjects', async () => {
    await rejectsWith401(await auth.sign(USER_A, { iss: 'https://evil.example/auth/v1' }));
    await rejectsWith401(await auth.sign(USER_A, { aud: 'anon' }));
    await rejectsWith401(await auth.sign(USER_A, { role: 'service_role' }));
    await rejectsWith401(await auth.sign(USER_A, { is_anonymous: true }));
    await rejectsWith401(await auth.sign('not-a-uuid'));
  });

  it('rejects symmetric (HS256) and unsigned tokens', async () => {
    const hs256 = await new SignJWT({ role: 'authenticated' })
      .setProtectedHeader({ alg: 'HS256', kid: 'test-key' })
      .setIssuer(TEST_ISSUER)
      .setAudience('authenticated')
      .setSubject(USER_A)
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('a-shared-secret-of-sufficient-length!'));
    await rejectsWith401(hs256);
    const [, payload] = (await auth.sign(USER_A)).split('.');
    const header = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
    await rejectsWith401(`${header}.${payload}.`);
  });

  it('rejects garbage', async () => {
    await rejectsWith401('not.a.token');
    await rejectsWith401('');
  });

  it('answers 503, not 401, when the public keys cannot be fetched', async () => {
    const token = await auth.sign(USER_A);
    const failures: [string, unknown][] = [
      ['timeout', new errors.JWKSTimeout()],
      ['refused connection', new TypeError('fetch failed')],
      [
        'error answer',
        new errors.JOSEError('Expected 200 OK from the JSON Web Key Set HTTP response'),
      ],
      ['broken key set', new errors.JWKSInvalid()],
    ];
    for (const [name, failure] of failures) {
      const keys: JWTVerifyGetKey = () => Promise.reject(failure);
      const err = await createTokenVerifier(TEST_ISSUER, keys)(token).catch((e: unknown) => e);
      expect(err, name).toMatchObject({ status: 503 });
    }
  });

  it('still answers 401 for a token whose key id is unknown', async () => {
    const keys: JWTVerifyGetKey = () => Promise.reject(new errors.JWKSNoMatchingKey());
    const err = await createTokenVerifier(
      TEST_ISSUER,
      keys,
    )(await auth.sign(USER_A)).catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 401 });
  });
});

describe('withUser', () => {
  const userA = async (): Promise<AuthUser> => auth.verifyToken(await auth.sign(USER_A));

  it('runs queries as role authenticated with the user id', async () => {
    const row = await withUser(db, await userA(), async (tx) => {
      const { rows } = await tx.query<{ role: string; uid: string }>(
        'select current_user as role, auth.uid() as uid',
      );
      return rows[0];
    });
    expect(row).toEqual({ role: 'authenticated', uid: USER_A });
  });

  it('applies RLS: the user sees only their own profile', async () => {
    const ids = await withUser(db, await userA(), async (tx) =>
      (await tx.query<{ id: string }>('select id from public.profiles')).rows.map((r) => r.id),
    );
    expect(ids).toEqual([USER_A]);
  });

  it('cannot write the shared catalog', async () => {
    const changed = await withUser(db, await userA(), (tx) =>
      tx.query(
        `update public.content_units set title_he = 'x' where catalog_key = 'tanakh' returning id`,
      ),
    );
    expect(changed.rows).toEqual([]);
  });

  it('ends the role and claims with the transaction, also after an error', async () => {
    await withUser(db, await userA(), (tx) => tx.query('select 1/0')).catch(() => {});
    const { rows } = await db.query<{ role: string; uid: string | null }>(
      'select current_user as role, auth.uid() as uid',
    );
    expect(rows[0]).toEqual({ role: 'postgres', uid: null });
  });

  it('rolls back on error', async () => {
    await withUser(db, await userA(), async (tx) => {
      await tx.query(`update public.profiles set display_name = 'temp' where id = $1`, [USER_A]);
      throw new Error('boom');
    }).catch(() => {});
    const { rows } = await db.query<{ display_name: string }>(
      'select display_name from public.profiles where id = $1',
      [USER_A],
    );
    expect(rows[0]?.display_name).toBe('a');
  });

  it('reads as the user with readAsUser, and cannot write there', async () => {
    const uid = await readAsUser(db, await userA(), async (tx) => {
      const { rows } = await tx.query<{ uid: string }>('select auth.uid() as uid');
      return rows[0]?.uid;
    });
    expect(uid).toBe(USER_A);
    await expect(
      readAsUser(db, await userA(), (tx) =>
        tx.query(`update public.profiles set display_name = 'x' where id = $1`, [USER_A]),
      ),
    ).rejects.toThrow(/read-only/);
  });
});
