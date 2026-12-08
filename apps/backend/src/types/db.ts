/**
 * The minimal database interface the repositories need.
 * Implemented by the pg pool in production and by PGlite in tests,
 * so the same SQL runs against real PostgreSQL in both.
 */
export type Db = {
  query<T>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
  /**
   * Runs `fn` in one transaction on one connection: committed when `fn` resolves,
   * rolled back when it throws. `set local` settings end with the transaction.
   */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
};
