import type { Request, Response } from 'express';
import type { ApiSuccess } from '@learning-tracker/shared';
import { currentUser } from '../auth/requireAuth.ts';
import { isIsoDate } from '../services/hebrewCalendar.ts';
import {
  parseDaysUpdate,
  parseOptionalDate,
  type ScheduleService,
} from '../services/scheduleService.ts';
import { badRequest } from '../types/errors.ts';
import { parsePositiveInt, parseUuid } from './params.ts';

const send = <T>(res: Response, data: T) => res.json({ data } satisfies ApiSuccess<T>);

function parseDate(value: string | undefined): string {
  if (!isIsoDate(value)) throw badRequest('date must be a date (YYYY-MM-DD)');
  return value;
}

type DayRequest = Request<{ trackId: string; date: string }>;
type UnitRequest = Request<{ trackId: string; unitId: string }>;

export function createScheduleController(service: ScheduleService) {
  const setDay = (completed: boolean) => async (req: DayRequest, res: Response) => {
    const trackId = parseUuid(req.params.trackId, 'trackId');
    send(
      res,
      await service.setDay(currentUser(res), trackId, parseDate(req.params.date), completed),
    );
  };
  const setUnit = (completed: boolean) => async (req: UnitRequest, res: Response) => {
    const trackId = parseUuid(req.params.trackId, 'trackId');
    const unitId = parsePositiveInt(req.params.unitId, 'unitId');
    send(res, await service.setUnit(currentUser(res), trackId, unitId, completed));
  };

  return {
    async getToday(_req: Request, res: Response) {
      send(res, await service.getToday(currentUser(res)));
    },

    async getSchedule(req: Request<{ trackId: string }>, res: Response) {
      const trackId = parseUuid(req.params.trackId, 'trackId');
      const from = parseOptionalDate(req.query.from, 'from');
      const to = parseOptionalDate(req.query.to, 'to');
      send(res, await service.getSchedule(currentUser(res), trackId, from, to));
    },

    async setDays(req: Request<{ trackId: string }>, res: Response) {
      const trackId = parseUuid(req.params.trackId, 'trackId');
      send(res, await service.setDays(currentUser(res), trackId, parseDaysUpdate(req.body)));
    },

    async markThrough(req: DayRequest, res: Response) {
      const trackId = parseUuid(req.params.trackId, 'trackId');
      await service.markThrough(currentUser(res), trackId, parseDate(req.params.date));
      res.status(204).end();
    },

    markDay: setDay(true),
    unmarkDay: setDay(false),
    markUnit: setUnit(true),
    unmarkUnit: setUnit(false),
  };
}
