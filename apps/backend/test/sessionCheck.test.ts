/** Tokens of a session that ended (signed out) are rejected: sessionCheck.ts. */
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withSessionCheck } from '../src/auth/sessionCheck.ts';
import { silentLogger } from '../src/config/logger.ts';
import type { Db } from '../src/types/db.ts';
import { HttpError } from '../src/types/errors.ts';
import { createTestAuth, type TestAuth } from './helpers/auth.ts';
import { createTestDatabase } from './helpers/testDb.ts';

const USER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SESSION = '11111111-1111-4111-8111-111111111111';

let pg: PGlite;
let db: Db;
let auth: TestAuth;

const status = (promise: Promise<unknown>) =>
  promise.then(
    () => 200,
    (err: unknown) => (err instanceof HttpError ? err.status : 500),
  );

beforeAll(async () => {
  auth = await createTestAuth();
  ({ pg, db } = await createTestDatabase());
  await pg.query(`insert into auth.users (id, email) values ($1, 'a@x'), ($2, 'b@x')`, [
    USER,
    OTHER,
  ]);
});

afterAll(async () => {
  await pg?.close();
});

describe('withSessionCheck', () => {
  it('accepts a token while its session exists, and rejects it once the user signed out', async () => {
    await pg.query(`insert into auth.sessions (id, user_id) values ($1, $2)`, [SESSION, USER]);
    const verify = withSessionCheck(auth.verifyToken, db, silentLogger, 0);
    const token = await auth.sign(USER, { session_id: SESSION });
    expect(await status(verify(token))).toBe(200);
    await pg.query(`delete from auth.sessions where id = $1`, [SESSION]);
    expect(await status(verify(token))).toBe(401);
  });

  it('rejects a session of another user and a token without a session', async () => {
    await pg.query(`insert into auth.sessions (id, user_id) values ($1, $2)`, [SESSION, OTHER]);
    const verify = withSessionCheck(auth.verifyToken, db, silentLogger, 0);
    expect(await status(verify(await auth.sign(USER, { session_id: SESSION })))).toBe(401);
    expect(await status(verify(await auth.sign(USER, { session_id: undefined })))).toBe(401);
    await pg.query(`delete from auth.sessions`);
  });

  it('asks the database once a minute per session, not per request', async () => {
    await pg.query(`insert into auth.sessions (id, user_id) values ($1, $2)`, [SESSION, USER]);
    let queries = 0;
    const counting: Db = { ...db, query: (text, params) => (queries++, db.query(text, params)) };
    const verify = withSessionCheck(auth.verifyToken, counting, silentLogger);
    const token = await auth.sign(USER, { session_id: SESSION });
    for (let i = 0; i < 5; i++) expect(await status(verify(token))).toBe(200);
    expect(queries).toBe(2); // whether auth.sessions can be read, then the session once
    await pg.query(`delete from auth.sessions`);
  });

  it('still rejects invalid tokens', async () => {
    const verify = withSessionCheck(auth.verifyToken, db, silentLogger, 0);
    expect(await status(verify(await auth.signWithForeignKey(USER)))).toBe(401);
  });

  it('is skipped when auth.sessions cannot be read', async () => {
    const plain: Db = {
      ...db,
      query: async <T>(text: string, params?: unknown[]) =>
        text.includes('to_regclass') ? { rows: [{ ok: false }] as T[] } : db.query<T>(text, params),
    };
    const verify = withSessionCheck(auth.verifyToken, plain, silentLogger, 0);
    expect(await status(verify(await auth.sign(USER, { session_id: SESSION })))).toBe(200);
  });

  it('answers 503 when the database cannot be reached', async () => {
    const down: Db = { ...db, query: () => Promise.reject(new Error('connection refused')) };
    const verify = withSessionCheck(auth.verifyToken, down, silentLogger, 0);
    expect(await status(verify(await auth.sign(USER, { session_id: SESSION })))).toBe(503);
  });
});
