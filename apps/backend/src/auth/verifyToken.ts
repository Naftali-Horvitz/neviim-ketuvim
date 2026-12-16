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

/** Errors that mean the token itself is not acceptable (as opposed to the keys being unavailable). */
const TOKEN_ERRORS = [
  errors.JWTExpired,
  errors.JWTClaimValidationFailed,
  errors.JWTInvalid,
  errors.JWSInvalid,
  errors.JWSSignatureVerificationFailed,
  errors.JOSEAlgNotAllowed,
  errors.JOSENotSupported,
  errors.JWKSNoMatchingKey,
  errors.JWKSMultipleMatchingKeys,
];
const isTokenError = (err: unknown) => TOKEN_ERRORS.some((type) => err instanceof type);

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
      if (isTokenError(err)) throw unauthorized(INVALID);
      // Anything else means the public keys could not be fetched or read (timeout, refused
      // connection, an error answer, a broken key set): our problem, not the client's token.
      throw serviceUnavailable('Authentication is unavailable');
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
