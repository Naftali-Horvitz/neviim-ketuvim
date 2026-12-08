import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config/env.ts';

const DB = 'postgresql://user:pw@localhost:5432/postgres';
const SUPABASE = 'https://abc.supabase.co';

describe('loadConfig', () => {
  it('applies safe defaults', () => {
    expect(loadConfig({ DATABASE_URL: DB, SUPABASE_URL: SUPABASE })).toEqual({
      nodeEnv: 'development',
      port: 3001,
      databaseUrl: DB,
      databaseSsl: true,
      databaseSslCaFile: undefined,
      supabaseUrl: SUPABASE,
      corsOrigins: ['http://localhost:5173'],
      logLevel: 'info',
    });
  });

  it('parses all variables', () => {
    const config = loadConfig({
      DATABASE_URL: DB,
      SUPABASE_URL: SUPABASE,
      PORT: '8080',
      NODE_ENV: 'production',
      DATABASE_SSL: 'false',
      CORS_ORIGINS: 'https://a.example/, https://b.example',
      LOG_LEVEL: 'warn',
    });
    expect(config).toMatchObject({
      port: 8080,
      nodeEnv: 'production',
      databaseSsl: false,
      corsOrigins: ['https://a.example', 'https://b.example'],
      logLevel: 'warn',
    });
  });

  it('strips a trailing slash from SUPABASE_URL', () => {
    expect(loadConfig({ DATABASE_URL: DB, SUPABASE_URL: `${SUPABASE}/` }).supabaseUrl).toBe(
      SUPABASE,
    );
  });

  it.each([
    [{}, /Missing DATABASE_URL/],
    [{ DATABASE_URL: 'not a url' }, /not a valid URL/],
    [{ DATABASE_URL: 'mysql://x@y/z' }, /postgresql/],
    [{ DATABASE_URL: `${DB}?sslmode=require` }, /sslmode/],
    [{ DATABASE_URL: DB }, /Missing SUPABASE_URL/],
    [{ DATABASE_URL: DB, SUPABASE_URL: 'abc' }, /SUPABASE_URL is not a valid URL/],
    [{ DATABASE_URL: DB, SUPABASE_URL: 'ftp://abc.supabase.co' }, /project URL/],
    [{ DATABASE_URL: DB, SUPABASE_URL: `${SUPABASE}/auth/v1` }, /project URL/],
    [{ DATABASE_URL: DB, SUPABASE_URL: SUPABASE, PORT: 'abc' }, /PORT/],
    [{ DATABASE_URL: DB, SUPABASE_URL: SUPABASE, DATABASE_SSL: 'yes' }, /DATABASE_SSL/],
    [{ DATABASE_URL: DB, SUPABASE_URL: SUPABASE, CORS_ORIGINS: '*' }, /explicit origins/],
    [{ DATABASE_URL: DB, SUPABASE_URL: SUPABASE, NODE_ENV: 'staging' }, /NODE_ENV/],
    [{ DATABASE_URL: DB, SUPABASE_URL: SUPABASE, LOG_LEVEL: 'verbose' }, /LOG_LEVEL/],
  ])('rejects invalid config %j', (env, message) => {
    expect(() => loadConfig(env)).toThrow(ConfigError);
    expect(() => loadConfig(env)).toThrow(message);
  });
});
