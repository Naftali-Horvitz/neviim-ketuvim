import { createApp } from './app.ts';
import { createSupabaseTokenVerifier } from './auth/verifyToken.ts';
import { createDatabase } from './config/database.ts';
import { ConfigError, loadConfig } from './config/env.ts';
import { createLogger } from './config/logger.ts';
import { createCatalogRepository } from './repositories/catalogRepository.ts';
import { validateCatalog } from './services/validateCatalog.ts';

function start() {
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error(`Configuration error: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }

  const logger = createLogger(config.logLevel);
  const db = createDatabase(config);
  const app = createApp({
    db,
    corsOrigins: config.corsOrigins,
    logger,
    verifyToken: createSupabaseTokenVerifier(config.supabaseUrl),
  });

  const server = app.listen(config.port, () => {
    logger.info(`API listening on http://localhost:${config.port} (${config.nodeEnv})`);
    void checkCatalog();
  });

  /** Startup sanity check: logs a warning if the DB catalog is unreachable or inconsistent. */
  async function checkCatalog() {
    try {
      const repo = createCatalogRepository(db);
      const [books, chapters] = await Promise.all([repo.findAllBooks(), repo.findAllChapters()]);
      const issues = validateCatalog(books, chapters);
      if (issues.length === 0) {
        logger.info(`Catalog OK: ${books.length} books, ${chapters.length} chapters`);
      } else {
        logger.error('Catalog validation failed', { issues });
      }
    } catch (err) {
      logger.warn('Could not verify catalog (database unreachable?)', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close(() => {
      void db.close().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
