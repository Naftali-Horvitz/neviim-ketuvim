import type { RequestHandler, Response } from 'express';
import { unauthorized } from '../types/errors.ts';
import type { AuthUser, TokenVerifier } from './verifyToken.ts';

const BEARER = /^Bearer ([A-Za-z0-9\-_.]+)$/;

/** Rejects the request with 401 unless it carries a valid `Authorization: Bearer <token>`. */
export function requireAuth(verify: TokenVerifier): RequestHandler {
  return async (req, res, next) => {
    const match = BEARER.exec(req.headers.authorization ?? '');
    if (!match?.[1]) {
      next(unauthorized());
      return;
    }
    try {
      res.locals.user = await verify(match[1]);
      // Responses for a signed-in user must never be cached by browsers or proxies.
      res.set('Cache-Control', 'private, no-store');
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** The user set by `requireAuth`. */
export function currentUser(res: Response): AuthUser {
  const user = res.locals.user as AuthUser | undefined;
  if (!user) throw new Error('currentUser() used on a route without requireAuth');
  return user;
}
