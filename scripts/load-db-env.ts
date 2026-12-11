import { loadEnvConfig } from '@next/env';

export function loadDatabaseToolEnv() {
  return loadEnvConfig(process.cwd(), true, {
    info() {},
    error() { throw new Error('Could not load the database environment settings.'); },
  }).combinedEnv;
}
