import { PGlite } from '@electric-sql/pglite';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { listSqlFiles, setupDatabase, type SqlRunner } from '../scripts/dbSetup.ts';
import { readSql, SUPABASE_DIR } from './helpers/testDb.ts';

let pg: PGlite | undefined;
let tmp: string | undefined;

afterEach(async () => {
  await pg?.close();
  pg = undefined;
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  tmp = undefined;
});

/** Empty database with Supabase's roles and auth schema, like a fresh Supabase project. */
async function freshDb(): Promise<{ pg: PGlite; runner: SqlRunner }> {
  const db = new PGlite();
  await db.exec(readSql('local', 'emulate_supabase.sql'));
  pg = db;
  return {
    pg: db,
    runner: {
      exec: async (sql) => {
        await db.exec(sql);
      },
      query: async <T>(sql: string, params?: unknown[]) => ({
        rows: (await db.query<T>(sql, params)).rows,
      }),
    },
  };
}

const MIGRATIONS = listSqlFiles(join(SUPABASE_DIR, 'migrations'));
const SEEDS = listSqlFiles(join(SUPABASE_DIR, 'seeds'));

const count = async (db: PGlite, sql: string) => (await db.query<{ n: number }>(sql)).rows[0]?.n;

describe('setupDatabase', () => {
  it('applies migrations + seed on an empty database and records the migration', async () => {
    const { pg: db, runner } = await freshDb();
    const result = await setupDatabase(runner, SUPABASE_DIR);
    expect(result).toEqual({
      applied: MIGRATIONS,
      skipped: [],
      seeds: SEEDS,
      checks: expect.any(Number) as number,
    });
    expect(result.checks).toBeGreaterThan(10);
    expect(await count(db, 'select count(*)::int as n from public.chapters')).toBe(742);
    expect(
      (
        await db.query<{ version: string }>(
          'select version from supabase_migrations.schema_migrations order by version',
        )
      ).rows.map((r) => r.version),
    ).toEqual(MIGRATIONS.map((f) => f.split('_')[0]));
  });

  it('is safe to run again (skips applied migrations, no duplicates)', async () => {
    const { pg: db, runner } = await freshDb();
    await setupDatabase(runner, SUPABASE_DIR);
    const again = await setupDatabase(runner, SUPABASE_DIR);
    expect(again).toMatchObject({ applied: [], skipped: MIGRATIONS });
    expect(await count(db, 'select count(*)::int as n from public.chapters')).toBe(742);
  });

  it('rolls back everything if verification fails', async () => {
    const { pg: db, runner } = await freshDb();
    tmp = mkdtempSync(join(tmpdir(), 'dbsetup-'));
    cpSync(SUPABASE_DIR, tmp, { recursive: true });
    writeFileSync(
      join(tmp, 'seeds', '00_legacy_catalog.sql'),
      "insert into public.books values (1,'joshua','יהושע','neviim',1,24);",
    );
    await expect(setupDatabase(runner, tmp)).rejects.toThrow(/Catalog verification failed/);
    expect((await db.query(`select to_regclass('public.books') as t`)).rows).toEqual([{ t: null }]);
    expect(
      (await db.query(`select to_regclass('supabase_migrations.schema_migrations') as t`)).rows,
    ).toEqual([{ t: null }]);
  });
});
