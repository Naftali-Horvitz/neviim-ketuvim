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

  const queryWith =
    (client: pg.Pool | pg.PoolClient) =>
    async <T>(text: string, params?: unknown[]) => {
      const result = await client.query(text, params);
      return { rows: result.rows as T[] };
    };

  const db: DatabasePool = {
    query: queryWith(pool),
    async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      let broken = false;
      const tx: Db = {
        query: queryWith(client),
        transaction: () => Promise.reject(new Error('Nested transactions are not supported')),
      };
      try {
        await client.query('begin');
        const result = await fn(tx);
        await client.query('commit');
        return result;
      } catch (err) {
        // A connection that cannot even roll back is discarded, not returned to the pool.
        await client.query('rollback').catch(() => (broken = true));
        throw err;
      } finally {
        client.release(broken);
      }
    },
    close: () => pool.end(),
  };
  return db;
}
