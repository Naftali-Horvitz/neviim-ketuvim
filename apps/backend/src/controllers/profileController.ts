import type { Request, Response } from 'express';
import type { ApiSuccess, Profile } from '@learning-tracker/shared';
import { currentUser } from '../auth/requireAuth.ts';
import { parseProfileUpdate, type ProfileService } from '../services/profileService.ts';

const send = (res: Response, data: Profile) => res.json({ data } satisfies ApiSuccess<Profile>);

export function createProfileController(service: ProfileService) {
  return {
    async getMe(_req: Request, res: Response) {
      send(res, await service.getMe(currentUser(res)));
    },

    async updateMe(req: Request, res: Response) {
      const update = parseProfileUpdate(req.body);
      send(res, await service.updateMe(currentUser(res), update));
    },
  };
}
