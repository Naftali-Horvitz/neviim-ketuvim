/**
 * CLI: npm run db:setup
 * Applies migrations + seed to the database in DATABASE_URL (apps/backend/.env).
 */
import { join } from 'node:path';
import pg from 'pg';
import { sslOptions } from '../src/config/database.ts';
import { ConfigError, loadConfig } from '../src/config/env.ts';
import { setupDatabase } from './dbSetup.ts';

const SUPABASE_DIR = join(import.meta.dirname, '..', '..', '..', 'supabase');

async function main() {
  const config = loadConfig();
  const { hostname, username } = new URL(config.databaseUrl);
  console.log(`Database: ${username}@${hostname}`);

  const client = new pg.Client({
    connectionString: config.databaseUrl,
    ssl: sslOptions(config),
    connectionTimeoutMillis: 10_000,
  });
  await client.connect();
  try {
    const result = await setupDatabase(
      {
        exec: async (sql) => {
          await client.query(sql);
        },
        query: async <T>(sql: string, params?: unknown[]) => {
          const r = await client.query(sql, params);
          return { rows: r.rows as T[] };
        },
      },
      SUPABASE_DIR,
      (m) => console.log(`  ${m}`),
    );
    console.log(
      `Done. Applied ${result.applied.length} migration(s), skipped ${result.skipped.length}, ` +
        `ran ${result.seeds.length} seed file(s); ${result.checks} verification checks passed.`,
    );
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  if (err instanceof ConfigError) console.error(`Configuration error: ${err.message}`);
  else
    console.error(
      `db:setup failed — no changes were saved.\n${err instanceof Error ? err.message : String(err)}`,
    );
  process.exit(1);
});
