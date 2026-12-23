import type { Logger } from '../config/logger.ts';
import type { Db } from '../types/db.ts';
import { HttpError, serviceUnavailable, unauthorized } from '../types/errors.ts';
import type { AuthUser, TokenVerifier } from './verifyToken.ts';

/** How long a session found in the database is trusted without asking again. */
export const SESSION_CHECK_TTL_MS = 60_000;
const MAX_REMEMBERED = 10_000;

/**
 * Rejects tokens whose sign-in session no longer exists.
 *
 * A Supabase access token stays valid until it expires (up to an hour), also after the user signed
 * out. Signing out deletes the session (`auth.sessions`), so the API checks that the token's
 * `session_id` is still there. A session found is remembered for `ttlMs`, so a signed-in user costs
 * one query a minute, not one per request; after sign-out a token stops working within that time.
 *
 * If the database user cannot read `auth.sessions` (a plain PostgreSQL without Supabase Auth), the
 * check is skipped with a warning, so the API keeps working as before.
 */
export function withSessionCheck(
  verify: TokenVerifier,
  db: Db,
  logger: Logger,
  ttlMs = SESSION_CHECK_TTL_MS,
): TokenVerifier {
  /** Session id → when it has to be checked again. */
  const known = new Map<string, number>();
  let available: Promise<boolean> | undefined;

  const isAvailable = () =>
    (available ??= db
      .query<{ ok: boolean }>(
        `select to_regclass('auth.sessions') is not null
           and has_table_privilege('auth.sessions', 'select') as ok`,
      )
      .then(({ rows }) => {
        const ok = rows[0]?.ok === true;
        if (ok) logger.info('Session check: on (signed-out tokens are rejected)');
        else logger.warn('Session check: off (auth.sessions cannot be read)');
        return ok;
      })
      .catch((err: unknown) => {
        available = undefined; // try again with the next request
        throw err;
      }));

  async function sessionExists(user: AuthUser, sessionId: string): Promise<boolean> {
    const { rows } = await db.query<{ ok: boolean }>(
      `select exists (select 1 from auth.sessions where id = $1 and user_id = $2) as ok`,
      [sessionId, user.id],
    );
    return rows[0]?.ok === true;
  }

  return async (token) => {
    const user = await verify(token);
    const sessionId = user.claims.session_id;
    const now = Date.now();
    if (typeof sessionId === 'string' && (known.get(sessionId) ?? 0) > now) return user;
    let exists: boolean;
    try {
      if (!(await isAvailable())) return user;
      if (typeof sessionId !== 'string') throw unauthorized('Invalid or expired token');
      exists = await sessionExists(user, sessionId);
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw serviceUnavailable('Authentication is unavailable');
    }
    if (!exists) {
      known.delete(sessionId);
      throw unauthorized('The session has ended');
    }
    if (known.size >= MAX_REMEMBERED) known.clear();
    known.set(sessionId, now + ttlMs);
    return user;
  };
}
