/**
 * In-memory PostgreSQL (PGlite) with the real Supabase migrations and seeds applied.
 * Emulates Supabase's API roles (anon, authenticated) so RLS/privileges can be tested.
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
  await pg.exec(`
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
  `);
  for (const file of listSqlFiles(join(SUPABASE_DIR, 'migrations'))) {
    await pg.exec(readSql('migrations', file));
  }
  await runSeeds(pg);

  const db: Db = {
    async query<T>(text: string, params?: unknown[]) {
      const result = await pg.query<T>(text, params);
      return { rows: result.rows };
    },
  };
  return { pg, db };
}
