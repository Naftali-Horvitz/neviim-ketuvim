import express, { type Express } from 'express';
import { silentLogger, type Logger } from './config/logger.ts';
import { createCatalogController } from './controllers/catalogController.ts';
import { createHealthController } from './controllers/healthController.ts';
import { cors } from './middleware/cors.ts';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.ts';
import { requestLogger } from './middleware/requestLogger.ts';
import { createCatalogRepository } from './repositories/catalogRepository.ts';
import { createContentRepository } from './repositories/contentRepository.ts';
import { createApiRouter } from './routes/index.ts';
import { createCatalogService } from './services/catalogService.ts';
import { createHealthService } from './services/healthService.ts';
import type { Db } from './types/db.ts';

export type AppDeps = {
  db: Db;
  corsOrigins?: readonly string[];
  logger?: Logger;
};

/** Builds the Express app. Has no side effects (no listen, no env reads) so tests can use it. */
export function createApp({ db, corsOrigins = [], logger = silentLogger }: AppDeps): Express {
  const catalogRepository = createCatalogRepository(db);
  const controllers = {
    catalog: createCatalogController(
      createCatalogService(catalogRepository, createContentRepository(db)),
    ),
    health: createHealthController(createHealthService(catalogRepository, logger)),
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.use(requestLogger(logger));
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use('/api', cors(corsOrigins), createApiRouter(controllers));
  app.use(notFoundHandler);
  app.use(errorHandler(logger));
  return app;
}
