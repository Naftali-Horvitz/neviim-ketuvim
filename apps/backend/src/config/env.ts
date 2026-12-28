import type { LogLevel } from './logger.ts';

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export type AppConfig = {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  databaseUrl: string;
  databaseSsl: boolean;
  databaseSslCaFile: string | undefined;
  /** Project URL, e.g. https://<ref>.supabase.co — used to verify access tokens. Public, not a secret. */
  supabaseUrl: string;
  corsOrigins: string[];
  logLevel: LogLevel;
  /** Optional free Sefaria API key, for the reading screen's texts. Backend only. */
  sefariaApiKey: string | undefined;
};

type RawEnv = Record<string, string | undefined>;

const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error'];
const NODE_ENVS: readonly AppConfig['nodeEnv'][] = ['development', 'production', 'test'];

function oneOf<T extends string>(name: string, value: string, allowed: readonly T[]): T {
  if (!(allowed as readonly string[]).includes(value)) {
    throw new ConfigError(`${name} must be one of: ${allowed.join(', ')} (got "${value}")`);
  }
  return value as T;
}

/**
 * Reads and validates the backend configuration from environment variables.
 * Fails fast with a clear message instead of silently using unsafe defaults.
 */
export function loadConfig(env: RawEnv = process.env): AppConfig {
  const read = (name: string) => env[name]?.trim() || undefined;

  const databaseUrl = read('DATABASE_URL');
  if (!databaseUrl) {
    throw new ConfigError(
      'Missing DATABASE_URL. Copy apps/backend/.env.example to apps/backend/.env',
    );
  }
  let parsedDbUrl: URL;
  try {
    parsedDbUrl = new URL(databaseUrl);
  } catch {
    throw new ConfigError('DATABASE_URL is not a valid URL');
  }
  if (!['postgres:', 'postgresql:'].includes(parsedDbUrl.protocol)) {
    throw new ConfigError('DATABASE_URL must start with postgresql://');
  }
  if (parsedDbUrl.searchParams.has('sslmode')) {
    throw new ConfigError('Remove "sslmode" from DATABASE_URL; use DATABASE_SSL instead');
  }

  const supabaseUrl = read('SUPABASE_URL')?.replace(/\/+$/, '');
  if (!supabaseUrl) {
    throw new ConfigError('Missing SUPABASE_URL (Supabase Dashboard → Project Settings → API)');
  }
  let parsedSupabaseUrl: URL;
  try {
    parsedSupabaseUrl = new URL(supabaseUrl);
  } catch {
    throw new ConfigError('SUPABASE_URL is not a valid URL');
  }
  if (
    !['https:', 'http:'].includes(parsedSupabaseUrl.protocol) ||
    parsedSupabaseUrl.pathname !== '/'
  ) {
    throw new ConfigError('SUPABASE_URL must be the project URL, e.g. https://<ref>.supabase.co');
  }

  const port = Number(read('PORT') ?? '3001');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigError('PORT must be an integer between 1 and 65535');
  }

  const ssl = read('DATABASE_SSL') ?? 'true';
  if (ssl !== 'true' && ssl !== 'false')
    throw new ConfigError('DATABASE_SSL must be true or false');

  const corsOrigins = (read('CORS_ORIGINS') ?? 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  for (const origin of corsOrigins) {
    if (origin === '*') throw new ConfigError('CORS_ORIGINS must list explicit origins, not "*"');
    try {
      new URL(origin);
    } catch {
      throw new ConfigError(`CORS_ORIGINS contains an invalid origin: "${origin}"`);
    }
  }

  return {
    nodeEnv: oneOf('NODE_ENV', read('NODE_ENV') ?? 'development', NODE_ENVS),
    port,
    databaseUrl,
    databaseSsl: ssl === 'true',
    databaseSslCaFile: read('DATABASE_SSL_CA_FILE'),
    supabaseUrl,
    corsOrigins,
    logLevel: oneOf('LOG_LEVEL', read('LOG_LEVEL') ?? 'info', LOG_LEVELS),
    sefariaApiKey: read('SEFARIA_API_KEY'),
  };
}
