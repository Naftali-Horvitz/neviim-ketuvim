/**
 * Applies pending migrations, the seed and the catalog verification to a database,
 * all inside ONE transaction: if anything fails (including verification), nothing is saved.
 *
 * Non-destructive: it only runs the repository's migration/seed files, which create
 * objects and insert rows idempotently. It never drops or deletes anything.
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
  books: number;
  chapters: number;
};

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
  const migrations = readdirSync(join(supabaseDir, 'migrations'))
    .filter((f) => /^\d+_.+\.sql$/.test(f))
    .sort();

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

    log('seed     seed.sql');
    await db.exec(read('seed.sql'));

    log('verify   tests/verify_catalog.sql');
    const checks = await db.query<{
      check_name: string;
      expected: string;
      actual: string;
      passed: boolean;
    }>(read('tests', 'verify_catalog.sql'));
    const failed = checks.rows
      .filter((c) => !c.passed)
      .map((c) => `${c.check_name}: expected ${c.expected}, got ${c.actual}`);
    if (failed.length > 0) throw new CatalogVerificationError(failed);

    const counts = await db.query<{ books: number; chapters: number }>(
      'select (select count(*)::int from public.books) as books, (select count(*)::int from public.chapters) as chapters',
    );
    await db.exec('commit');
    return {
      applied,
      skipped,
      books: counts.rows[0]?.books ?? 0,
      chapters: counts.rows[0]?.chapters ?? 0,
    };
  } catch (err) {
    await db.exec('rollback').catch(() => {});
    throw err;
  }
}
