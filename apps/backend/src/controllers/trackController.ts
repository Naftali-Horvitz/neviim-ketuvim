import type { Request, Response } from 'express';
import type { ApiSuccess } from '@learning-tracker/shared';
import { currentUser } from '../auth/requireAuth.ts';
import { parseTrackCreate, parseTrackUpdate, type TrackService } from '../services/trackService.ts';
import { parseUuid } from './params.ts';

const send = <T>(res: Response, data: T, status = 200) =>
  res.status(status).json({ data } satisfies ApiSuccess<T>);

type TrackRequest = Request<{ trackId: string }>;

export function createTrackController(service: TrackService) {
  return {
    async listTemplates(_req: Request, res: Response) {
      send(res, await service.listTemplates());
    },

    async list(_req: Request, res: Response) {
      send(res, await service.list(currentUser(res)));
    },

    async get(req: TrackRequest, res: Response) {
      send(res, await service.get(currentUser(res), parseUuid(req.params.trackId, 'trackId')));
    },

    async create(req: Request, res: Response) {
      const input = parseTrackCreate(req.body);
      send(res, await service.create(currentUser(res), input), 201);
    },

    async update(req: TrackRequest, res: Response) {
      const id = parseUuid(req.params.trackId, 'trackId');
      const update = parseTrackUpdate(req.body);
      send(res, await service.rename(currentUser(res), id, update));
    },

    async remove(req: TrackRequest, res: Response) {
      await service.remove(currentUser(res), parseUuid(req.params.trackId, 'trackId'));
      res.status(204).end();
    },
  };
}
