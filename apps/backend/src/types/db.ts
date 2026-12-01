/**
 * The minimal database interface the repositories need.
 * Implemented by the pg pool in production and by PGlite in tests,
 * so the same SQL runs against real PostgreSQL in both.
 */
export type Db = {
  query<T>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
};
