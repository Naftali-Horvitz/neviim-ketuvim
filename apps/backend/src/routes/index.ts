import express, { Router, type RequestHandler } from 'express';
import type { createCatalogController } from '../controllers/catalogController.ts';
import type { createHealthController } from '../controllers/healthController.ts';
import type { createProfileController } from '../controllers/profileController.ts';

type Controllers = {
  catalog: ReturnType<typeof createCatalogController>;
  health: ReturnType<typeof createHealthController>;
  profile: ReturnType<typeof createProfileController>;
};

/** All REST routes, mounted under /api. */
export function createApiRouter(
  { catalog, health, profile }: Controllers,
  auth: RequestHandler,
): Router {
  const router = Router();
  // Bodies are parsed only after authentication, and only where an endpoint needs one.
  const json = express.json({ limit: '10kb' });
  router.get('/health', health.getHealth);
  router.get('/catalog/collections', catalog.listCollections);
  router.get('/catalog/units/:unitId', catalog.getUnit);
  router.get('/catalog/units/:unitId/children', catalog.listChildren);
  router.get('/catalog/stats', catalog.getStats);
  // Signed-in user
  router.get('/me', auth, profile.getMe);
  router.patch('/me', auth, json, profile.updateMe);
  // Legacy (removed in G10)
  router.get('/books', catalog.listBooks);
  router.get('/books/:bookId/chapters', catalog.listChaptersOfBook);
  router.get('/chapters/:sequence', catalog.getChapterBySequence);
  return router;
}
