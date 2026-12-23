/**
 * In-memory PostgreSQL (PGlite) with the real Supabase migrations and seeds applied.
 * supabase/local/emulate_supabase.sql adds Supabase's API roles (anon, authenticated) and a
 * minimal auth schema, so RLS and privileges can be tested.
 */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listSqlFiles } from '../../scripts/dbSetup.ts';
import type { Db } from '../../src/types/db.ts';

export const SUPABASE_DIR = join(import.meta.dirname, '..', '..', '..', '..', 'supabase');
export const readSql = (...parts: string[]) => readFileSync(join(SUPABASE_DIR, ...parts), 'utf8');

/** Runs every file in supabase/seeds, in order (seeds are idempotent). */
export async function runSeeds(pg: PGlite): Promise<void> {
  for (const file of listSqlFiles(join(SUPABASE_DIR, 'seeds'))) {
    await pg.exec(readSql('seeds', file));
  }
}

export async function createTestDatabase(): Promise<{ pg: PGlite; db: Db }> {
  const pg = new PGlite();
  await pg.exec(readSql('local', 'emulate_supabase.sql'));
  for (const file of listSqlFiles(join(SUPABASE_DIR, 'migrations'))) {
    await pg.exec(readSql('migrations', file));
  }
  await runSeeds(pg);

  const db: Db = {
    async query<T>(text: string, params?: unknown[]) {
      const result = await pg.query<T>(text, params);
      return { rows: result.rows };
    },
    transaction: (fn, settings = {}, options = {}) =>
      pg.transaction(async (tx) => {
        // Like production: a read-only transaction cannot write.
        if (options.readOnly) await tx.query('set transaction read only');
        for (const [name, value] of Object.entries(settings)) {
          await tx.query(`select set_config($1, $2, true)`, [name, value]);
        }
        return fn({
          async query<T>(text: string, params?: unknown[]) {
            return { rows: (await tx.query<T>(text, params)).rows };
          },
          transaction: () => Promise.reject(new Error('Nested transactions are not supported')),
        });
      }),
  };
  return { pg, db };
}

/**
 * Runs `fn` like a request through Supabase: as `anon` (userId = null) or as an
 * `authenticated` user whose JWT `sub` is `userId` (so auth.uid() returns it).
 */
export async function asUser<T>(
  pg: PGlite,
  userId: string | null,
  fn: () => Promise<T>,
): Promise<T> {
  const claims = userId ? JSON.stringify({ sub: userId, role: 'authenticated' }) : '';
  await pg.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
  await pg.exec(`set role ${userId ? 'authenticated' : 'anon'}`);
  try {
    return await fn();
  } finally {
    await pg.exec('reset role');
    await pg.query(`select set_config('request.jwt.claims', '', false)`);
  }
}
