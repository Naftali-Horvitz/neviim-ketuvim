/**
 * The minimal database interface the repositories need.
 * Implemented by the pg pool in production and by PGlite in tests,
 * so the same SQL runs against real PostgreSQL in both.
 */
export type Db = {
  query<T>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
  /**
   * Runs `fn` in one transaction on one connection: committed when `fn` resolves,
   * rolled back when it throws. `settings` are set for the transaction only (`set_config(…,
   * true)`), together with its start, so they cost no extra round trip to the database.
   */
  transaction<T>(
    fn: (tx: Db) => Promise<T>,
    settings?: TransactionSettings,
    options?: TransactionOptions,
  ): Promise<T>;
};

/**
 * `readOnly`: the transaction may not write (PostgreSQL enforces it), so its result is returned as
 * soon as `fn` resolves, and the commit runs after that, without making the caller wait for it.
 */
export type TransactionOptions = { readOnly?: boolean };

/** Settings (name → value) that last for one transaction, e.g. `role`. */
export type TransactionSettings = Readonly<Record<string, string>>;
