import { describe, expect, it } from 'vitest';
import { ApiError, createApiClient } from './client.ts';

function stubFetch(status: number, body: unknown) {
  const calls: string[] = [];
  const inits: RequestInit[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push(String(input));
    inits.push(init ?? {});
    return new Response(body === undefined ? 'not json' : JSON.stringify(body), { status });
  };
  return { fetchImpl, calls, inits };
}

const stats = { collections: [] };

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

  it('fails with TIMEOUT when the backend does not answer in time', async () => {
    const fetchImpl: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
      });
    await expect(createApiClient('', fetchImpl, 20).getHealth()).rejects.toMatchObject({
      code: 'TIMEOUT',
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

  it('sends no Authorization header to public endpoints', async () => {
    const { fetchImpl, inits } = stubFetch(200, { data: stats });
    await createApiClient('', fetchImpl).getCatalogStats();
    expect(inits[0]?.headers).toEqual({ Accept: 'application/json' });
  });

  it('sends the access token to /api/me', async () => {
    const profile = { id: 'u1', email: null, displayName: 'יוסי', createdAt: 'x' };
    const { fetchImpl, calls, inits } = stubFetch(200, { data: profile });
    expect(await createApiClient('', fetchImpl).getMe('tok')).toEqual(profile);
    expect(calls).toEqual(['/api/me']);
    expect(inits[0]).toMatchObject({
      method: 'GET',
      headers: { Authorization: 'Bearer tok' },
      body: undefined,
    });
  });

  it('PATCHes /api/me with a JSON body', async () => {
    const { fetchImpl, inits } = stubFetch(200, { data: {} });
    await createApiClient('', fetchImpl).updateMe('tok', { displayName: 'דן' });
    expect(inits[0]).toMatchObject({
      method: 'PATCH',
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer tok',
        'Content-Type': 'application/json',
      },
      body: '{"displayName":"דן"}',
    });
    expect(inits[0]!.signal).toBeInstanceOf(AbortSignal);
  });

  it('surfaces 401 as an ApiError', async () => {
    const { fetchImpl } = stubFetch(401, { error: { code: 'UNAUTHORIZED', message: 'no' } });
    await expect(createApiClient('', fetchImpl).getMe('bad')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });
  });

  it('sends the token, method and query of user endpoints', async () => {
    const { fetchImpl, calls, inits } = stubFetch(200, { data: { days: [] } });
    const api = createApiClient('', fetchImpl);
    await api.getSchedule('tok', 'abc', { from: '2026-12-01', to: undefined });
    await api.setDay('tok', 'abc', '2026-12-03', false);
    await api.getStats('tok', {});
    expect(calls).toEqual([
      '/api/tracks/abc/schedule?from=2026-12-01',
      '/api/tracks/abc/days/2026-12-03',
      '/api/stats',
    ]);
    expect(inits.map((i) => i.method)).toEqual(['GET', 'DELETE', 'GET']);
    expect((inits[0]!.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it('returns nothing for 204 No Content', async () => {
    const fetchImpl: typeof fetch = async () => new Response(null, { status: 204 });
    await expect(createApiClient('', fetchImpl).deleteTrack('tok', 'abc')).resolves.toBeUndefined();
  });
});
