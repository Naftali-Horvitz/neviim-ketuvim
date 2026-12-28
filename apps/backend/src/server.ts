import { createApp } from './app.ts';
import { withSessionCheck } from './auth/sessionCheck.ts';
import { createSupabaseTokenVerifier } from './auth/verifyToken.ts';
import { createDatabase } from './config/database.ts';
import { ConfigError, loadConfig } from './config/env.ts';
import { createLogger } from './config/logger.ts';
import { createContentRepository } from './repositories/contentRepository.ts';
import { createSefariaClient } from './services/sefariaClient.ts';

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
  const db = createDatabase(config, logger);
  const app = createApp({
    db,
    corsOrigins: config.corsOrigins,
    logger,
    verifyToken: withSessionCheck(createSupabaseTokenVerifier(config.supabaseUrl), db, logger),
    sefaria: createSefariaClient({ apiKey: config.sefariaApiKey }),
  });

  const server = app.listen(config.port, () => {
    logger.info(`API listening on http://localhost:${config.port} (${config.nodeEnv})`);
    void checkCatalog();
  });

  /** Startup sanity check: logs a warning if the DB catalog is unreachable or empty. */
  async function checkCatalog() {
    try {
      const collections = await createContentRepository(db).getCollectionStats();
      if (collections.length === 0) {
        logger.error('The catalog is empty. Run: npm run db:setup');
      } else {
        const summary = collections.map((c) => `${c.catalogKey} (${c.leafCount} units)`);
        logger.info(`Catalog OK: ${summary.join(', ')}`);
      }
    } catch (err) {
      logger.warn('Could not verify catalog (database unreachable, or db:setup not run?)', {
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
