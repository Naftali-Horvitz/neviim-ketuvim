import { describe, expect, it } from 'vitest';
import { ApiError, createApiClient } from './client.ts';

function stubFetch(status: number, body: unknown) {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    calls.push(String(input));
    return new Response(body === undefined ? 'not json' : JSON.stringify(body), { status });
  };
  return { fetchImpl, calls };
}

const stats = { totalBooks: 34, neviimBooks: 21, ketuvimBooks: 13, totalChapters: 742 };

describe('api client', () => {
  it('calls the backend /api path and unwraps data', async () => {
    const { fetchImpl, calls } = stubFetch(200, { data: stats });
    const api = createApiClient('', fetchImpl);
    expect(await api.getCatalogStats()).toEqual(stats);
    expect(calls).toEqual(['/api/catalog/stats']);
  });

  it('prefixes a configured base URL (trailing slash removed)', async () => {
    const { fetchImpl, calls } = stubFetch(200, { data: stats });
    await createApiClient('https://api.example.com/', fetchImpl).getCatalogStats();
    expect(calls).toEqual(['https://api.example.com/api/catalog/stats']);
  });

  it('throws ApiError with the server error code and message', async () => {
    const { fetchImpl } = stubFetch(404, { error: { code: 'NOT_FOUND', message: 'nope' } });
    const err = await createApiClient('', fetchImpl)
      .getCatalogStats()
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'NOT_FOUND', status: 404, message: 'nope' });
  });

  it('throws ApiError for non-JSON error responses', async () => {
    const { fetchImpl } = stubFetch(502, undefined);
    await expect(createApiClient('', fetchImpl).getCatalogStats()).rejects.toMatchObject({
      code: 'HTTP_ERROR',
      status: 502,
    });
  });

  it('throws a NETWORK_ERROR when the backend is unreachable', async () => {
    const fetchImpl: typeof fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(createApiClient('', fetchImpl).getHealth()).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });

  it('returns the degraded health body on 503', async () => {
    const health = {
      status: 'degraded',
      database: 'unavailable',
      uptimeSeconds: 1,
      timestamp: 'x',
    };
    const { fetchImpl } = stubFetch(503, { data: health });
    expect(await createApiClient('', fetchImpl).getHealth()).toEqual(health);
  });
});
