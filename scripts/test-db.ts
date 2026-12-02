import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { requireDatabaseUrl } from '../src/lib/env';
import { loadDatabaseToolEnv } from './load-db-env';

try {
  loadDatabaseToolEnv();
  requireDatabaseUrl('DATABASE_URL_TEST');
  const vitest = join(dirname(require.resolve('vitest/package.json')), 'vitest.mjs');
  const test = spawnSync(process.execPath, [vitest, 'run', '--config', 'vitest.db.config.mts'], { stdio: 'inherit' });
  process.exitCode = test.status ?? 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Could not start the database tests.');
  process.exitCode = 1;
}
