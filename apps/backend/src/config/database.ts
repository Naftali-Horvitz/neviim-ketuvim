import { readFileSync } from 'node:fs';
import pg from 'pg';
import type { Db } from '../types/db.ts';
import type { AppConfig } from './env.ts';

export type DatabasePool = Db & { close(): Promise<void> };

/** TLS options for the database connection, from DATABASE_SSL / DATABASE_SSL_CA_FILE. */
export function sslOptions(config: AppConfig): pg.ClientConfig['ssl'] {
  if (!config.databaseSsl) return false;
  return config.databaseSslCaFile
    ? { ca: readFileSync(config.databaseSslCaFile, 'utf8'), rejectUnauthorized: true }
    : { rejectUnauthorized: false };
}

/** Creates the PostgreSQL connection pool. Only the backend ever connects to the database. */
export function createDatabase(config: AppConfig): DatabasePool {
  const ssl = sslOptions(config);

  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    ssl,
    max: 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 10_000,
    application_name: 'learning-tracker-backend',
  });

  return {
    async query<T>(text: string, params?: unknown[]) {
      const result = await pool.query(text, params);
      return { rows: result.rows as T[] };
    },
    close: () => pool.end(),
  };
}
