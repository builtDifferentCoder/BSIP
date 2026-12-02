import { loadEnvConfig } from '@next/env';

export function loadDatabaseToolEnv() {
  loadEnvConfig(process.cwd(), true, {
    info() {},
    error() { throw new Error('Could not load the database environment settings.'); },
  });
}
