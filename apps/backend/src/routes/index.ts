import { Router } from 'express';
import type { createCatalogController } from '../controllers/catalogController.ts';
import type { createHealthController } from '../controllers/healthController.ts';

type Controllers = {
  catalog: ReturnType<typeof createCatalogController>;
  health: ReturnType<typeof createHealthController>;
};

/** All REST routes, mounted under /api. */
export function createApiRouter({ catalog, health }: Controllers): Router {
  const router = Router();
  router.get('/health', health.getHealth);
  router.get('/books', catalog.listBooks);
  router.get('/books/:bookId/chapters', catalog.listChaptersOfBook);
  router.get('/chapters/:sequence', catalog.getChapterBySequence);
  router.get('/catalog/stats', catalog.getStats);
  return router;
}
