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

    async listBooks(_req: Request, res: Response) {
      send(res, await service.listBooks());
    },

    async listChaptersOfBook(req: Request<{ bookId: string }>, res: Response) {
      const bookId = parsePositiveInt(req.params.bookId, 'bookId');
      send(res, await service.listChaptersOfBook(bookId));
    },

    async getChapterBySequence(req: Request<{ sequence: string }>, res: Response) {
      const sequence = parsePositiveInt(req.params.sequence, 'sequence');
      send(res, await service.getChapterBySequence(sequence));
    },

    async search(req: Request, res: Response) {
      send(res, await service.search(parseSearchText(req.query.q)));
    },

    async getStats(_req: Request, res: Response) {
      send(res, await service.getStats());
    },
  };
}
