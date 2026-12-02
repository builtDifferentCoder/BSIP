import { defineConfig } from 'drizzle-kit';
import { requireDatabaseUrl } from './src/lib/env';
import { loadDatabaseToolEnv } from './scripts/load-db-env';
import './src/server/db/connection';

loadDatabaseToolEnv();

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: requireDatabaseUrl('DATABASE_URL_TEST') },
});
