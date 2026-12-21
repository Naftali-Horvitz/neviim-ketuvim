import type { RequestHandler } from 'express';

/**
 * Allows cross-origin requests only from the configured origins.
 * Requests from other origins get no CORS headers, so browsers block them.
 * Preflight (OPTIONS) is answered before sign-in is checked, and browsers keep its answer for two
 * hours (Chrome's limit), so most requests do not pay for it.
 */
export function cors(allowedOrigins: readonly string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);
  return (req, res, next) => {
    const origin = req.headers.origin;
    res.vary('Origin');
    if (origin && allowed.has(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.set('Access-Control-Max-Age', '7200');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  };
}
