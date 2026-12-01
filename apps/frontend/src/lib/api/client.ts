import type { ApiErrorBody, CatalogStats, HealthStatus } from '@learning-tracker/shared';

/** Error from the backend API (or from failing to reach it). */
export class ApiError extends Error {
  readonly status: number | undefined;
  readonly code: string;

  constructor(message: string, code: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

const isErrorBody = (body: unknown): body is ApiErrorBody =>
  typeof body === 'object' &&
  body !== null &&
  'error' in body &&
  typeof (body as ApiErrorBody).error?.message === 'string';

export type ApiClient = ReturnType<typeof createApiClient>;

/**
 * Thin client for our backend REST API. This is the frontend's only data source:
 * it never talks to the database directly.
 */
export function createApiClient(baseUrl = '', fetchImpl: typeof fetch = fetch) {
  const root = baseUrl.trim().replace(/\/+$/, '');

  async function get<T>(path: string, { allowStatus = [] as number[] } = {}): Promise<T> {
    let res: Response;
    try {
      res = await fetchImpl(`${root}/api${path}`, { headers: { Accept: 'application/json' } });
    } catch (err) {
      throw new ApiError(
        `Cannot reach the API: ${err instanceof Error ? err.message : String(err)}`,
        'NETWORK_ERROR',
      );
    }
    const body: unknown = await res.json().catch(() => undefined);
    if (!res.ok && !allowStatus.includes(res.status)) {
      if (isErrorBody(body)) throw new ApiError(body.error.message, body.error.code, res.status);
      throw new ApiError(`API request failed with status ${res.status}`, 'HTTP_ERROR', res.status);
    }
    if (typeof body !== 'object' || body === null || !('data' in body)) {
      throw new ApiError('Unexpected API response', 'INVALID_RESPONSE', res.status);
    }
    return (body as { data: T }).data;
  }

  return {
    // 503 still carries a health body ("degraded"), so it is not an error here.
    getHealth: () => get<HealthStatus>('/health', { allowStatus: [503] }),
    getCatalogStats: () => get<CatalogStats>('/catalog/stats'),
  };
}

export const api = createApiClient(import.meta.env.VITE_API_BASE_URL);
