import type {
  ApiErrorBody,
  CatalogStats,
  ContentTopic,
  ContentUnit,
  ContentUnitWithAncestors,
  CustomBook,
  CustomBookCreate,
  CustomBookUpdate,
  DaysChange,
  DaysUpdate,
  HealthStatus,
  Profile,
  ProfileUpdate,
  ProgressChange,
  Stats,
  Today,
  Track,
  TrackCreate,
  TrackSchedule,
  TrackSummary,
  TrackTemplate,
  UnitProgress,
  UnitText,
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
 * How long a request may take before it fails with `TIMEOUT`. Long enough for the free server to
 * wake up (up to about a minute), so a request never waits for ever.
 */
export const REQUEST_TIMEOUT_MS = 70_000;

/**
 * Thin client for our backend REST API. This is the frontend's only data source:
 * it never talks to the database directly.
 */
export function createApiClient(
  baseUrl = '',
  fetchImpl: typeof fetch = fetch,
  timeoutMs = REQUEST_TIMEOUT_MS,
) {
  const root = baseUrl.trim().replace(/\/+$/, '');

  type RequestOptions = {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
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
    const signal = AbortSignal.timeout(timeoutMs);
    const timedOut = () => new ApiError('The API did not answer in time', 'TIMEOUT', undefined);
    let res: Response;
    try {
      res = await fetchImpl(`${root}/api${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
    } catch (err) {
      if (signal.aborted) throw timedOut();
      throw new ApiError(
        `Cannot reach the API: ${err instanceof Error ? err.message : String(err)}`,
        'NETWORK_ERROR',
      );
    }
    if (res.status === 204) return undefined as T;
    const json: unknown = await res.json().catch(() => undefined);
    if (signal.aborted) throw timedOut();
    if (!res.ok && !allowStatus.includes(res.status)) {
      if (isErrorBody(json)) throw new ApiError(json.error.message, json.error.code, res.status);
      throw new ApiError(`API request failed with status ${res.status}`, 'HTTP_ERROR', res.status);
    }
    if (typeof json !== 'object' || json === null || !('data' in json)) {
      throw new ApiError('Unexpected API response', 'INVALID_RESPONSE', res.status);
    }
    return (json as { data: T }).data;
  }

  const query = (params: Record<string, string | undefined>) => {
    const entries = Object.entries(params).filter((e): e is [string, string] => e[1] !== undefined);
    return entries.length ? `?${new URLSearchParams(entries)}` : '';
  };
  const track = (id: string) => `/tracks/${encodeURIComponent(id)}`;

  return {
    // 503 still carries a health body ("degraded"), so it is not an error here.
    getHealth: () => request<HealthStatus>('/health', { allowStatus: [503] }),
    getCatalogStats: () => request<CatalogStats>('/catalog/stats'),
    getMe: (token: string) => request<Profile>('/me', { token }),
    updateMe: (token: string, update: ProfileUpdate) =>
      request<Profile>('/me', { method: 'PATCH', token, body: update }),

    // Catalog (public)
    getCollections: () => request<ContentUnit[]>('/catalog/collections'),
    getUnit: (id: number) => request<ContentUnitWithAncestors>(`/catalog/units/${id}`),
    getChildren: (id: number) => request<ContentUnit[]>(`/catalog/units/${id}/children`),
    getTopics: (id: number) => request<ContentTopic[]>(`/catalog/units/${id}/topics`),
    searchCatalog: (q: string) =>
      request<ContentUnitWithAncestors[]>(`/catalog/search${query({ q })}`),
    getTemplates: () => request<TrackTemplate[]>('/catalog/templates'),

    // The user's own books (signed in)
    getMyBooks: (token: string) => request<CustomBook[]>('/my-books', { token }),
    getMyBook: (token: string, id: number) => request<CustomBook>(`/my-books/${id}`, { token }),
    getMyBookUnits: (token: string, id: number) =>
      request<ContentUnit[]>(`/my-books/${id}/units`, { token }),
    createMyBook: (token: string, input: CustomBookCreate) =>
      request<CustomBook>('/my-books', { method: 'POST', token, body: input }),
    updateMyBook: (token: string, id: number, update: CustomBookUpdate) =>
      request<CustomBook>(`/my-books/${id}`, { method: 'PATCH', token, body: update }),
    deleteMyBook: (token: string, id: number) =>
      request<void>(`/my-books/${id}`, { method: 'DELETE', token }),

    // Tracks, schedule and statistics (signed in)
    getTracks: (token: string) => request<TrackSummary[]>('/tracks', { token }),
    getTrack: (token: string, id: string) => request<Track>(track(id), { token }),
    createTrack: (token: string, input: TrackCreate) =>
      request<Track>('/tracks', { method: 'POST', token, body: input }),
    renameTrack: (token: string, id: string, title: string) =>
      request<Track>(track(id), { method: 'PATCH', token, body: { title } }),
    deleteTrack: (token: string, id: string) =>
      request<void>(track(id), { method: 'DELETE', token }),
    setTrackContent: (token: string, id: string, unitIds: number[]) =>
      request<Track>(`${track(id)}/content`, { method: 'PUT', token, body: { unitIds } }),
    restartTrack: (token: string, id: string) =>
      request<Track>(`${track(id)}/restart`, { method: 'POST', token }),
    /** The text of a unit for the reading screen, from Sefaria through the backend. */
    getUnitText: (token: string, unitId: number) =>
      request<UnitText>(`/catalog/units/${unitId}/text`, { token }),
    getUnitProgress: (token: string, unitId: number) =>
      request<UnitProgress[]>(`/catalog/units/${unitId}/progress`, { token }),
    getSchedule: (token: string, id: string, range: { from?: string; to?: string } = {}) =>
      request<TrackSchedule>(`${track(id)}/schedule${query(range)}`, { token }),
    setDay: (token: string, id: string, date: string, completed: boolean) =>
      request<ProgressChange>(`${track(id)}/days/${date}`, {
        method: completed ? 'PUT' : 'DELETE',
        token,
      }),
    setDays: (token: string, id: string, dates: string[], completed: boolean) =>
      request<DaysChange>(`${track(id)}/days`, {
        method: 'PUT',
        token,
        body: { dates, completed } satisfies DaysUpdate,
      }),
    markThrough: (token: string, id: string, date: string) =>
      request<void>(`${track(id)}/days/${date}/through`, { method: 'PUT', token }),
    setUnit: (token: string, id: string, unitId: number, completed: boolean) =>
      request<ProgressChange>(`${track(id)}/progress/${unitId}`, {
        method: completed ? 'PUT' : 'DELETE',
        token,
      }),
    getToday: (token: string) => request<Today>('/today', { token }),
    getStats: (token: string, options: { trackId?: string; from?: string; to?: string } = {}) =>
      request<Stats>(`/stats${query(options)}`, { token }),
  };
}

export const api = createApiClient(import.meta.env.VITE_API_BASE_URL);
