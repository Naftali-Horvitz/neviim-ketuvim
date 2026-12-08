/**
 * Test keys standing in for a Supabase project's signing keys: tokens are signed
 * locally and verified by the real verifier against a local key set.
 */
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from 'jose';
import { createTokenVerifier, type TokenVerifier } from '../../src/auth/verifyToken.ts';

export const TEST_ISSUER = 'https://test-project.supabase.co/auth/v1';

export type TestAuth = {
  verifyToken: TokenVerifier;
  /** A Supabase-like access token for `userId`; `claims` override the defaults. */
  sign(userId: string, claims?: JWTPayload, options?: { expiresIn?: string }): Promise<string>;
  /** A token signed with a different key (not in the project's key set). */
  signWithForeignKey(userId: string): Promise<string>;
};

async function signer(kid: string) {
  const { privateKey, publicKey } = await generateKeyPair('ES256');
  const sign = (userId: string, claims: JWTPayload = {}, { expiresIn = '1h' } = {}) =>
    new SignJWT({
      iss: TEST_ISSUER,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'user@example.com',
      is_anonymous: false,
      aal: 'aal1',
      session_id: '00000000-0000-4000-8000-000000000000',
      ...claims,
    })
      .setProtectedHeader({ alg: 'ES256', kid, typ: 'JWT' })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(expiresIn)
      .sign(privateKey);
  return { sign, jwk: { ...(await exportJWK(publicKey)), kid, alg: 'ES256', use: 'sig' } };
}

export async function createTestAuth(): Promise<TestAuth> {
  const project = await signer('test-key');
  const foreign = await signer('test-key'); // same kid, different key
  return {
    verifyToken: createTokenVerifier(TEST_ISSUER, createLocalJWKSet({ keys: [project.jwk] })),
    sign: project.sign,
    signWithForeignKey: (userId) => foreign.sign(userId),
  };
}
