import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp, type AppDeps } from '../../src/app.ts';

export type TestServer = {
  get(path: string, headers?: Record<string, string>): Promise<Response>;
  request(path: string, init: RequestInit): Promise<Response>;
  close(): Promise<void>;
};

/** Starts the real Express app on a random local port and calls it over HTTP. */
export async function startTestServer(deps: AppDeps): Promise<TestServer> {
  const server: Server = await new Promise((resolve) => {
    const s = createApp(deps).listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;
  return {
    get: (path, headers) => fetch(base + path, { headers }),
    request: (path, init) => fetch(base + path, init),
    close: () => new Promise((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}
