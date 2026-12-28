import express, { Router, type RequestHandler } from 'express';
import type { createCatalogController } from '../controllers/catalogController.ts';
import type { createCustomContentController } from '../controllers/customContentController.ts';
import type { createHealthController } from '../controllers/healthController.ts';
import type { createProfileController } from '../controllers/profileController.ts';
import type { createScheduleController } from '../controllers/scheduleController.ts';
import type { createStatsController } from '../controllers/statsController.ts';
import type { createTextController } from '../controllers/textController.ts';
import type { createTrackController } from '../controllers/trackController.ts';
import { sharedCache } from '../middleware/sharedCache.ts';

type Controllers = {
  catalog: ReturnType<typeof createCatalogController>;
  customContent: ReturnType<typeof createCustomContentController>;
  health: ReturnType<typeof createHealthController>;
  profile: ReturnType<typeof createProfileController>;
  schedule: ReturnType<typeof createScheduleController>;
  stats: ReturnType<typeof createStatsController>;
  text: ReturnType<typeof createTextController>;
  track: ReturnType<typeof createTrackController>;
};

/** All REST routes, mounted under /api. */
export function createApiRouter(
  { catalog, customContent, health, profile, schedule, stats, text, track }: Controllers,
  auth: RequestHandler,
): Router {
  const router = Router();
  // Bodies are parsed only after authentication, and only where an endpoint needs one.
  const json = express.json({ limit: '10kb' });
  // A track may list up to 1000 unit ids; a mark of several days up to 1000 dates.
  const largeJson = express.json({ limit: '64kb' });
  router.get('/health', health.getHealth);
  // Shared content: the same for everyone, kept by browsers (sharedCache.ts).
  router.get('/catalog/collections', sharedCache, catalog.listCollections);
  router.get('/catalog/units/:unitId', sharedCache, catalog.getUnit);
  router.get('/catalog/units/:unitId/children', sharedCache, catalog.listChildren);
  router.get('/catalog/units/:unitId/topics', sharedCache, catalog.listTopics);
  router.get('/catalog/stats', sharedCache, catalog.getStats);
  router.get('/catalog/templates', sharedCache, track.listTemplates);
  router.get('/catalog/search', sharedCache, catalog.search);
  // Signed-in user
  router.get('/me', auth, profile.getMe);
  router.patch('/me', auth, json, profile.updateMe);
  router.get('/tracks', auth, track.list);
  router.post('/tracks', auth, largeJson, track.create);
  router.get('/tracks/:trackId', auth, track.get);
  router.patch('/tracks/:trackId', auth, json, track.update);
  router.delete('/tracks/:trackId', auth, track.remove);
  router.put('/tracks/:trackId/content', auth, largeJson, track.setContent);
  router.post('/tracks/:trackId/restart', auth, track.restart);
  router.get('/catalog/units/:unitId/progress', auth, track.unitProgress);
  router.get('/catalog/units/:unitId/text', auth, text.getUnitText);
  router.get('/today', auth, schedule.getToday);
  router.get('/stats', auth, stats.getStats);
  router.get('/tracks/:trackId/schedule', auth, schedule.getSchedule);
  router.put('/tracks/:trackId/days', auth, largeJson, schedule.setDays);
  router.put('/tracks/:trackId/days/:date', auth, schedule.markDay);
  router.delete('/tracks/:trackId/days/:date', auth, schedule.unmarkDay);
  router.put('/tracks/:trackId/days/:date/through', auth, schedule.markThrough);
  router.put('/tracks/:trackId/progress/:unitId', auth, schedule.markUnit);
  router.delete('/tracks/:trackId/progress/:unitId', auth, schedule.unmarkUnit);
  router.get('/my-books', auth, customContent.list);
  router.post('/my-books', auth, json, customContent.create);
  router.get('/my-books/:bookId', auth, customContent.get);
  router.patch('/my-books/:bookId', auth, json, customContent.update);
  router.delete('/my-books/:bookId', auth, customContent.remove);
  router.get('/my-books/:bookId/units', auth, customContent.listUnits);
  return router;
}
