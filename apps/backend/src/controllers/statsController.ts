import type { Request, Response } from 'express';
import type { ApiSuccess, Stats } from '@learning-tracker/shared';
import { currentUser } from '../auth/requireAuth.ts';
import { parseOptionalDate } from '../services/scheduleService.ts';
import type { StatsService } from '../services/statsService.ts';
import { parseUuid } from './params.ts';

export function createStatsController(service: StatsService) {
  return {
    async getStats(req: Request, res: Response) {
      const { trackId } = req.query;
      const options = {
        trackId: trackId === undefined ? undefined : parseUuid(String(trackId), 'trackId'),
        from: parseOptionalDate(req.query.from, 'from'),
        to: parseOptionalDate(req.query.to, 'to'),
      };
      const data = await service.getStats(currentUser(res), options);
      res.json({ data } satisfies ApiSuccess<Stats>);
    },
  };
}
