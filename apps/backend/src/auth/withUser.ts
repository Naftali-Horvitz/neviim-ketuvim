import type { Db } from '../types/db.ts';
import type { AuthUser } from './verifyToken.ts';

/**
 * Runs `fn` in a transaction as the user — the same way Supabase's Data API does:
 * role `authenticated` and the token's claims, so auth.uid() and RLS apply to every
 * query in `fn`. Both settings are `local` and end with the transaction.
 *
 * Use it for every query on user data; the backend's own connection bypasses RLS.
 */
export function withUser<T>(db: Db, user: AuthUser, fn: (tx: Db) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query(
      `select set_config('request.jwt.claims', $1, true), set_config('role', 'authenticated', true)`,
      [JSON.stringify(user.claims)],
    );
    return fn(tx);
  });
}
