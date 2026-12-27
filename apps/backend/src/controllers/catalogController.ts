import type { Request, Response } from 'express';
import type { ApiSuccess } from '@learning-tracker/shared';
import { parseSearchText, type CatalogService } from '../services/catalogService.ts';
import { parsePositiveInt } from './params.ts';

const send = <T>(res: Response, data: T) => res.json({ data } satisfies ApiSuccess<T>);

export function createCatalogController(service: CatalogService) {
  return {
    async listCollections(_req: Request, res: Response) {
      send(res, await service.listCollections());
    },

    async getUnit(req: Request<{ unitId: string }>, res: Response) {
      send(res, await service.getUnit(parsePositiveInt(req.params.unitId, 'unitId')));
    },

    async listChildren(req: Request<{ unitId: string }>, res: Response) {
      send(res, await service.listChildren(parsePositiveInt(req.params.unitId, 'unitId')));
    },

    async listTopics(req: Request<{ unitId: string }>, res: Response) {
      send(res, await service.listTopics(parsePositiveInt(req.params.unitId, 'unitId')));
    },

    async search(req: Request, res: Response) {
      send(res, await service.search(parseSearchText(req.query.q)));
    },

    async getStats(_req: Request, res: Response) {
      send(res, await service.getStats());
    },
  };
}
