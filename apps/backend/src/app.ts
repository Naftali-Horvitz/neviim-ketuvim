import express, { type Express } from 'express';
import { requireAuth } from './auth/requireAuth.ts';
import type { TokenVerifier } from './auth/verifyToken.ts';
import { silentLogger, type Logger } from './config/logger.ts';
import { createCatalogController } from './controllers/catalogController.ts';
import { createCustomContentController } from './controllers/customContentController.ts';
import { createHealthController } from './controllers/healthController.ts';
import { createProfileController } from './controllers/profileController.ts';
import { createScheduleController } from './controllers/scheduleController.ts';
import { createStatsController } from './controllers/statsController.ts';
import { createTrackController } from './controllers/trackController.ts';
import { cors } from './middleware/cors.ts';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.ts';
import { requestLogger } from './middleware/requestLogger.ts';
import { createCatalogRepository } from './repositories/catalogRepository.ts';
import { createContentRepository } from './repositories/contentRepository.ts';
import { createTemplateRepository } from './repositories/templateRepository.ts';
import { createApiRouter } from './routes/index.ts';
import { createCatalogService } from './services/catalogService.ts';
import { createHealthService } from './services/healthService.ts';
import { createCustomContentService } from './services/customContentService.ts';
import { createProfileService } from './services/profileService.ts';
import { createScheduleService } from './services/scheduleService.ts';
import { createStatsService } from './services/statsService.ts';
import { createTrackService } from './services/trackService.ts';
import type { Db } from './types/db.ts';
import { unauthorized } from './types/errors.ts';

export type AppDeps = {
  db: Db;
  corsOrigins?: readonly string[];
  logger?: Logger;
  /** Verifies access tokens. Without one, every authenticated endpoint answers 401. */
  verifyToken?: TokenVerifier;
  /** The current time; tests fix it to get a known "today". */
  now?: () => Date;
};

const rejectAllTokens: TokenVerifier = () => Promise.reject(unauthorized());

/** Builds the Express app. Has no side effects (no listen, no env reads) so tests can use it. */
export function createApp({
  db,
  corsOrigins = [],
  logger = silentLogger,
  verifyToken = rejectAllTokens,
  now = () => new Date(),
}: AppDeps): Express {
  const catalogRepository = createCatalogRepository(db);
  const controllers = {
    catalog: createCatalogController(
      createCatalogService(catalogRepository, createContentRepository(db)),
    ),
    customContent: createCustomContentController(createCustomContentService(db)),
    health: createHealthController(createHealthService(catalogRepository, logger)),
    profile: createProfileController(createProfileService(db)),
    schedule: createScheduleController(createScheduleService(db, now)),
    stats: createStatsController(createStatsService(db, now)),
    track: createTrackController(createTrackService(db, createTemplateRepository(db), now)),
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.use(requestLogger(logger));
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use('/api', cors(corsOrigins), createApiRouter(controllers, requireAuth(verifyToken)));
  app.use(notFoundHandler);
  app.use(errorHandler(logger));
  return app;
}
