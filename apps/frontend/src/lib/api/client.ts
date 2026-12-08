import type {
  ApiErrorBody,
  CatalogStats,
  HealthStatus,
  Profile,
  ProfileUpdate,
} from '@learning-tracker/shared';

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

  type RequestOptions = {
    method?: 'GET' | 'PATCH';
    /** Access token of the signed-in user (sent as `Authorization: Bearer`). */
    token?: string;
    body?: unknown;
    allowStatus?: number[];
  };

  async function request<T>(
    path: string,
    { method = 'GET', token, body, allowStatus = [] }: RequestOptions = {},
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let res: Response;
    try {
      res = await fetchImpl(`${root}/api${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (err) {
      throw new ApiError(
        `Cannot reach the API: ${err instanceof Error ? err.message : String(err)}`,
        'NETWORK_ERROR',
      );
    }
    const json: unknown = await res.json().catch(() => undefined);
    if (!res.ok && !allowStatus.includes(res.status)) {
      if (isErrorBody(json)) throw new ApiError(json.error.message, json.error.code, res.status);
      throw new ApiError(`API request failed with status ${res.status}`, 'HTTP_ERROR', res.status);
    }
    if (typeof json !== 'object' || json === null || !('data' in json)) {
      throw new ApiError('Unexpected API response', 'INVALID_RESPONSE', res.status);
    }
    return (json as { data: T }).data;
  }

  return {
    // 503 still carries a health body ("degraded"), so it is not an error here.
    getHealth: () => request<HealthStatus>('/health', { allowStatus: [503] }),
    getCatalogStats: () => request<CatalogStats>('/catalog/stats'),
    getMe: (token: string) => request<Profile>('/me', { token }),
    updateMe: (token: string, update: ProfileUpdate) =>
      request<Profile>('/me', { method: 'PATCH', token, body: update }),
  };
}

export const api = createApiClient(import.meta.env.VITE_API_BASE_URL);
