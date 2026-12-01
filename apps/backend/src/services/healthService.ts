import type { HealthStatus } from '@learning-tracker/shared';
import type { Logger } from '../config/logger.ts';
import type { CatalogRepository } from '../repositories/catalogRepository.ts';

export function createHealthService(repo: CatalogRepository, logger: Logger) {
  return {
    async check(): Promise<HealthStatus> {
      let database: HealthStatus['database'] = 'ok';
      try {
        await repo.ping();
      } catch (err) {
        database = 'unavailable';
        logger.warn('Health check: database unavailable', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return {
        status: database === 'ok' ? 'ok' : 'degraded',
        database,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      };
    },
  };
}

export type HealthService = ReturnType<typeof createHealthService>;
