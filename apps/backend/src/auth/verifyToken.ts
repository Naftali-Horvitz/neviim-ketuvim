import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import { serviceUnavailable, unauthorized } from '../types/errors.ts';

/** The signed-in user of a request, from a verified Supabase access token. */
export type AuthUser = {
  id: string;
  email: string | null;
  /** All verified claims; passed to PostgreSQL so auth.uid() and RLS work. */
  claims: JWTPayload;
};

export type TokenVerifier = (token: string) => Promise<AuthUser>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INVALID = 'Invalid or expired token';

/**
 * Verifies a Supabase Auth access token: signature (asymmetric keys only), issuer,
 * audience `authenticated`, expiry, and a signed-in (non-anonymous) user id.
 */
export function createTokenVerifier(issuer: string, keys: JWTVerifyGetKey): TokenVerifier {
  return async (token) => {
    let payload: JWTPayload;
    try {
      ({ payload } = await jwtVerify(token, keys, {
        issuer,
        audience: 'authenticated',
        algorithms: ['ES256', 'RS256'],
        requiredClaims: ['sub', 'exp'],
      }));
    } catch (err) {
      // The key set could not be fetched: our problem, not the client's.
      if (err instanceof errors.JWKSTimeout)
        throw serviceUnavailable('Authentication is unavailable');
      throw unauthorized(INVALID);
    }
    if (
      typeof payload.sub !== 'string' ||
      !UUID.test(payload.sub) ||
      payload.role !== 'authenticated' ||
      payload.is_anonymous === true
    ) {
      throw unauthorized(INVALID);
    }
    const email = typeof payload.email === 'string' && payload.email ? payload.email : null;
    return { id: payload.sub, email, claims: payload };
  };
}

/**
 * Verifier for the project's tokens, using its public keys (JWKS).
 * jose caches the keys and refetches them when a token has an unknown key id (rotation).
 */
export function createSupabaseTokenVerifier(supabaseUrl: string): TokenVerifier {
  const issuer = `${supabaseUrl}/auth/v1`;
  const keys = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`), {
    cacheMaxAge: 10 * 60_000,
    timeoutDuration: 5_000,
  });
  return createTokenVerifier(issuer, keys);
}
