import type { HealthStatus } from '@learning-tracker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/types/db.ts';
import { startTestServer, type TestServer } from './helpers/server.ts';

const workingDb: Db = { query: async () => ({ rows: [] }), transaction: (fn) => fn(workingDb) };
const brokenDb: Db = {
  query: async () => {
    throw new Error('connect ECONNREFUSED postgres://secret@db');
  },
  transaction: () => Promise.reject(new Error('connect ECONNREFUSED')),
};

let server: TestServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('GET /api/health', () => {
  it('returns 200 and ok when the database responds', async () => {
    server = await startTestServer({ db: workingDb });
    const res = await server.get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as { data: HealthStatus };
    expect(body.data).toMatchObject({ status: 'ok', database: 'ok' });
    expect(typeof body.data.uptimeSeconds).toBe('number');
    expect(Number.isNaN(Date.parse(body.data.timestamp))).toBe(false);
  });

  it('returns 503 and degraded when the database is unreachable, without leaking details', async () => {
    server = await startTestServer({ db: brokenDb });
    const res = await server.get('/api/health');
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(JSON.parse(text).data).toMatchObject({ status: 'degraded', database: 'unavailable' });
    expect(text).not.toContain('secret');
  });
});

describe('HTTP behaviour', () => {
  it('returns a JSON 404 for unknown routes', async () => {
    server = await startTestServer({ db: workingDb });
    const res = await server.get('/api/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /api/nope not found' },
    });
  });

  it('does not allow writes', async () => {
    server = await startTestServer({ db: workingDb });
    const res = await server.request('/api/catalog/collections', { method: 'POST', body: '{}' });
    expect(res.status).toBe(404);
  });

  it('returns a generic 500 when a query fails unexpectedly', async () => {
    server = await startTestServer({ db: brokenDb });
    const res = await server.get('/api/catalog/collections');
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });
    expect(text).not.toContain('secret');
  });

  it('does not expose the x-powered-by header', async () => {
    server = await startTestServer({ db: workingDb });
    const res = await server.get('/api/health');
    expect(res.headers.get('x-powered-by')).toBeNull();
  });
});

describe('CORS', () => {
  const origin = 'http://localhost:5173';

  it('allows configured origins', async () => {
    server = await startTestServer({ db: workingDb, corsOrigins: [origin] });
    const res = await server.get('/api/health', { Origin: origin });
    expect(res.headers.get('access-control-allow-origin')).toBe(origin);
  });

  it('answers preflight requests with 204', async () => {
    server = await startTestServer({ db: workingDb, corsOrigins: [origin] });
    const res = await server.request('/api/catalog/collections', {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-methods')).toBe(
      'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    );
    expect(res.headers.get('access-control-allow-headers')).toBe('Authorization, Content-Type');
    expect(res.headers.get('access-control-max-age')).toBe('7200');
  });

  it('answers preflight for endpoints that need sign-in, without a token', async () => {
    server = await startTestServer({ db: workingDb, corsOrigins: [origin] });
    const res = await server.request('/api/today', {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization',
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(origin);
  });

  it('sends no CORS headers to other origins', async () => {
    server = await startTestServer({ db: workingDb, corsOrigins: [origin] });
    const res = await server.get('/api/health', { Origin: 'https://evil.example' });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});
