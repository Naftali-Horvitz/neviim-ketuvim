import type { Request, Response } from 'express';
import type { ApiSuccess, HealthStatus } from '@learning-tracker/shared';
import type { HealthService } from '../services/healthService.ts';

export function createHealthController(service: HealthService) {
  return {
    async getHealth(_req: Request, res: Response) {
      const health = await service.check();
      res
        .status(health.status === 'ok' ? 200 : 503)
        .set('Cache-Control', 'no-store')
        .json({ data: health } satisfies ApiSuccess<HealthStatus>);
    },
  };
}
