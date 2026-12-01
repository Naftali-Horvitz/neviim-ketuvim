/**
 * In-memory PostgreSQL (PGlite) with the real Supabase migrations and seed applied.
 * Emulates Supabase's API roles (anon, authenticated) so RLS/privileges can be tested.
 */
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Db } from '../../src/types/db.ts';

export const SUPABASE_DIR = join(import.meta.dirname, '..', '..', '..', '..', 'supabase');
export const readSql = (...parts: string[]) => readFileSync(join(SUPABASE_DIR, ...parts), 'utf8');

export async function createTestDatabase(): Promise<{ pg: PGlite; db: Db }> {
  const pg = new PGlite();
  await pg.exec(`
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
  `);
  const migrations = readdirSync(join(SUPABASE_DIR, 'migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of migrations) await pg.exec(readSql('migrations', file));
  await pg.exec(readSql('seed.sql'));

  const db: Db = {
    async query<T>(text: string, params?: unknown[]) {
      const result = await pg.query<T>(text, params);
      return { rows: result.rows };
    },
  };
  return { pg, db };
}
