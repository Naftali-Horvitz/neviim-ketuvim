import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    // PGlite (in-memory PostgreSQL) startup + seeding takes a few seconds.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
