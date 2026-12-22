import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiErrorBody } from '@learning-tracker/shared';
import type { Logger } from '../config/logger.ts';
import { badRequest, HttpError, notFound } from '../types/errors.ts';

/** Errors thrown by express.json() for a malformed or oversized body. */
function bodyParserError(err: unknown): HttpError | null {
  const type = (err as { type?: unknown } | null)?.type;
  if (type === 'entity.parse.failed') return badRequest('Body is not valid JSON');
  if (type === 'entity.too.large') return new HttpError(413, 'BAD_REQUEST', 'Body is too large');
  return null;
}

/** Unknown routes → 404 JSON. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(notFound(`Route ${req.method} ${req.path} not found`));
};

/**
 * Converts every error to the standard `{ error }` body.
 * Unexpected errors are logged in full but returned as a generic 500,
 * so internal details (SQL, connection strings) never reach the client.
 */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (err: unknown, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    let body: ApiErrorBody;
    let status: number;
    err = bodyParserError(err) ?? err;
    if (err instanceof HttpError) {
      status = err.status;
      body = { error: { code: err.code, message: err.message } };
    } else {
      status = 500;
      body = { error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } };
      logger.error(`Unhandled error on ${req.method} ${req.originalUrl}`, {
        error: err instanceof Error ? (err.stack ?? err.message) : String(err),
      });
    }
    // An error may be passing (e.g. the database): never keep it in a cache.
    res.set('Cache-Control', 'no-store');
    res.status(status).json(body);
  };
}
