import { readFileSync } from 'node:fs';
import pg from 'pg';
import type { Db, TransactionOptions, TransactionSettings } from '../types/db.ts';
import type { AppConfig } from './env.ts';
import { silentLogger, type Logger } from './logger.ts';

export type DatabasePool = Db & { close(): Promise<void> };

/** TLS options for the database connection, from DATABASE_SSL / DATABASE_SSL_CA_FILE. */
export function sslOptions(config: AppConfig): pg.ClientConfig['ssl'] {
  if (!config.databaseSsl) return false;
  return config.databaseSslCaFile
    ? { ca: readFileSync(config.databaseSslCaFile, 'utf8'), rejectUnauthorized: true }
    : { rejectUnauthorized: false };
}

/** Creates the PostgreSQL connection pool. Only the backend ever connects to the database. */
export function createDatabase(config: AppConfig, logger: Logger = silentLogger): DatabasePool {
  const ssl = sslOptions(config);

  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    ssl,
    max: 10,
    connectionTimeoutMillis: 5_000,
    // Opening a connection to the database costs a TLS handshake (~160 ms from the server): keep
    // idle connections for 10 minutes, so requests after a pause do not wait for new ones.
    idleTimeoutMillis: 10 * 60_000,
    keepAlive: true,
    statement_timeout: 10_000,
    application_name: 'learning-tracker-backend',
  });

  // An idle connection closed by the database (restart, pooler timeout) must not crash the server:
  // the pool drops it and opens a new one when needed.
  pool.on('error', (err) => logger.warn('Idle database connection closed', { error: err.message }));

  const queryWith =
    (client: pg.Pool | pg.PoolClient) =>
    async <T>(text: string, params?: unknown[]) => {
      const result = await client.query(text, params);
      return { rows: result.rows as T[] };
    };

  const db: DatabasePool = {
    query: queryWith(pool),
    async transaction<T>(
      fn: (tx: Db) => Promise<T>,
      settings: TransactionSettings = {},
      { readOnly = false }: TransactionOptions = {},
    ): Promise<T> {
      const client = await pool.connect();
      let result: T;
      const tx: Db = {
        query: queryWith(client),
        transaction: () => Promise.reject(new Error('Nested transactions are not supported')),
      };
      try {
        // One round trip: the start of the transaction and its settings, as one simple query.
        // Values are escaped by the driver (escapeLiteral), since a simple query takes no parameters.
        const set = Object.entries(settings).map(
          ([name, value]) =>
            `set_config(${client.escapeLiteral(name)}, ${client.escapeLiteral(value)}, true)`,
        );
        const begin = readOnly ? 'begin read only' : 'begin';
        await client.query(set.length ? `${begin}; select ${set.join(', ')}` : begin);
        result = await fn(tx);
      } catch (err) {
        // A connection that cannot even roll back is discarded, not returned to the pool.
        const broken = await client.query('rollback').then(
          () => false,
          () => true,
        );
        client.release(broken);
        throw err;
      }
      const commit = client.query('commit').then(
        () => client.release(),
        (err: unknown) => {
          client.release(true);
          if (!readOnly) throw err;
        },
      );
      // A read-only transaction wrote nothing, so its answer does not wait for the commit; the
      // connection returns to the pool when the commit is done.
      if (!readOnly) await commit;
      return result;
    },
    close: () => pool.end(),
  };
  return db;
}
