import type { RequestHandler } from 'express';

/**
 * Shared content (the catalog and the track templates) is the same for everyone and changes only
 * when the database is updated (`npm run db:setup`). Browsers keep it for an hour, and for a day
 * after that they show it at once while they check for a newer one. So a change in the catalog
 * reaches the screens within about an hour. Errors are never kept (errorHandler).
 */
export const SHARED_CACHE = 'public, max-age=3600, stale-while-revalidate=86400';

export const sharedCache: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', SHARED_CACHE);
  next();
};
