/**
 * Applies pending migrations, all seed files and all verification queries to a database,
 * inside ONE transaction: if anything fails (including verification), nothing is saved.
 *
 *   supabase/migrations/*.sql   applied once each, in filename order
 *   supabase/seeds/*.sql        run every time, in filename order (must be idempotent)
 *   supabase/tests/verify_*.sql read-only checks; every row must have passed = true
 *
 * It only runs the repository's migration and seed files. They never touch user data; the only
 * objects ever dropped are the legacy books/chapters tables (20261218000000_drop_legacy_catalog).
 *
 * Applied migrations are recorded in `supabase_migrations.schema_migrations`,
 * the same table the Supabase CLI uses, so the CLI sees them as applied.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type SqlRunner = {
  /** Runs one or more SQL statements (no parameters). */
  exec(sql: string): Promise<void>;
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

export type SetupResult = {
  applied: string[];
  skipped: string[];
  seeds: string[];
  /** Number of verification checks that passed. */
  checks: number;
};

/** `.sql` files of a directory, sorted by name. */
export function listSqlFiles(dir: string, pattern = /\.sql$/): string[] {
  return readdirSync(dir)
    .filter((f) => pattern.test(f))
    .sort();
}

export class CatalogVerificationError extends Error {
  readonly failedChecks: string[];
  constructor(failedChecks: string[]) {
    super(`Catalog verification failed: ${failedChecks.join('; ')}`);
    this.name = 'CatalogVerificationError';
    this.failedChecks = failedChecks;
  }
}

export async function setupDatabase(
  db: SqlRunner,
  supabaseDir: string,
  log: (message: string) => void = () => {},
): Promise<SetupResult> {
  const read = (...parts: string[]) => readFileSync(join(supabaseDir, ...parts), 'utf8');
  const migrations = listSqlFiles(join(supabaseDir, 'migrations'), /^\d+_.+\.sql$/);
  const seeds = listSqlFiles(join(supabaseDir, 'seeds'));
  const verifications = listSqlFiles(join(supabaseDir, 'tests'), /^verify_.+\.sql$/);

  await db.exec('begin');
  try {
    await db.exec(`
      create schema if not exists supabase_migrations;
      create table if not exists supabase_migrations.schema_migrations (
        version text primary key,
        statements text[],
        name text
      );`);
    const { rows } = await db.query<{ version: string }>(
      'select version from supabase_migrations.schema_migrations',
    );
    const done = new Set(rows.map((r) => r.version));

    const applied: string[] = [];
    const skipped: string[] = [];
    for (const file of migrations) {
      const [version = '', ...rest] = file.replace(/\.sql$/, '').split('_');
      if (done.has(version)) {
        skipped.push(file);
        log(`skip     ${file} (already applied)`);
        continue;
      }
      log(`apply    ${file}`);
      const sql = read('migrations', file);
      await db.exec(sql);
      await db.query(
        'insert into supabase_migrations.schema_migrations (version, statements, name) values ($1, $2, $3)',
        [version, [sql], rest.join('_')],
      );
      applied.push(file);
    }

    for (const file of seeds) {
      log(`seed     seeds/${file}`);
      await db.exec(read('seeds', file));
    }

    let passed = 0;
    for (const file of verifications) {
      log(`verify   tests/${file}`);
      const checks = await db.query<{
        check_name: string;
        expected: string;
        actual: string;
        passed: boolean;
      }>(read('tests', file));
      const failed = checks.rows
        .filter((c) => !c.passed)
        .map((c) => `${file}: ${c.check_name}: expected ${c.expected}, got ${c.actual}`);
      if (failed.length > 0) throw new CatalogVerificationError(failed);
      passed += checks.rows.length;
    }

    await db.exec('commit');
    return { applied, skipped, seeds, checks: passed };
  } catch (err) {
    await db.exec('rollback').catch(() => {});
    throw err;
  }
}
