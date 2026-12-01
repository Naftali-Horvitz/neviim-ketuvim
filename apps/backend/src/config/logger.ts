export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type Logger = Record<LogLevel, (message: string, meta?: Record<string, unknown>) => void>;

const RANK: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

/** Minimal structured logger: one line per entry, filtered by level. */
export function createLogger(minLevel: LogLevel): Logger {
  const log = (level: LogLevel) => (message: string, meta?: Record<string, unknown>) => {
    if (RANK[level] < RANK[minLevel]) return;
    const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${message}`;
    const out = meta ? `${line} ${JSON.stringify(meta)}` : line;
    if (level === 'error' || level === 'warn') console.error(out);
    else console.log(out);
  };
  return { debug: log('debug'), info: log('info'), warn: log('warn'), error: log('error') };
}

/** Logger that discards everything (used in tests). */
export const silentLogger: Logger = { debug() {}, info() {}, warn() {}, error() {} };
