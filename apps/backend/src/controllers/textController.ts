import type { Request, Response } from 'express';
import type { ApiSuccess, UnitText } from '@learning-tracker/shared';
import type { TextService } from '../services/textService.ts';
import { parsePositiveInt } from './params.ts';

export function createTextController(service: TextService) {
  return {
    /** `GET /api/catalog/units/:unitId/text`: signed-in users only (decision R-4). */
    async getUnitText(req: Request<{ unitId: string }>, res: Response) {
      const text = await service.getUnitText(parsePositiveInt(req.params.unitId, 'unitId'));
      res.set('Cache-Control', 'private, max-age=3600');
      res.json({ data: text } satisfies ApiSuccess<UnitText>);
    },
  };
}
