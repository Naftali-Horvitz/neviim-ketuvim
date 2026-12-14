import type { Request, Response } from 'express';
import type { ApiSuccess } from '@learning-tracker/shared';
import { currentUser } from '../auth/requireAuth.ts';
import {
  parseBookCreate,
  parseBookUpdate,
  type CustomContentService,
} from '../services/customContentService.ts';
import { parsePositiveInt } from './params.ts';

const send = <T>(res: Response, data: T, status = 200) =>
  res.status(status).json({ data } satisfies ApiSuccess<T>);

type BookRequest = Request<{ bookId: string }>;
const bookId = (req: BookRequest) => parsePositiveInt(req.params.bookId, 'bookId');

export function createCustomContentController(service: CustomContentService) {
  return {
    async list(_req: Request, res: Response) {
      send(res, await service.list(currentUser(res)));
    },

    async get(req: BookRequest, res: Response) {
      send(res, await service.get(currentUser(res), bookId(req)));
    },

    async listUnits(req: BookRequest, res: Response) {
      send(res, await service.listUnits(currentUser(res), bookId(req)));
    },

    async create(req: Request, res: Response) {
      send(res, await service.create(currentUser(res), parseBookCreate(req.body)), 201);
    },

    async update(req: BookRequest, res: Response) {
      const id = bookId(req);
      send(res, await service.update(currentUser(res), id, parseBookUpdate(req.body)));
    },

    async remove(req: BookRequest, res: Response) {
      await service.remove(currentUser(res), bookId(req));
      res.status(204).end();
    },
  };
}
