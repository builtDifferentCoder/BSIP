import { defineConfig } from '@playwright/test';
import { loadDatabaseToolEnv } from './scripts/load-db-env';
import { authTestPort, requireDatabaseUrl } from './src/lib/env';

loadDatabaseToolEnv();
requireDatabaseUrl('DATABASE_URL');

const port = authTestPort();
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: './tests/auth',
  workers: 1,
  timeout: 120_000,
  use: { baseURL, channel: 'chrome' },
  webServer: {
    command: `node node_modules/next/dist/bin/next dev --hostname localhost --port ${port}`,
    url: baseURL,
    reuseExistingServer: true,
    env: { NEXT_PUBLIC_APP_URL: baseURL },
    timeout: 60_000,
  },
});
