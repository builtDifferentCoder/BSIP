import { defineConfig } from 'drizzle-kit';
import { loadDatabaseEnv, requireDatabaseUrl } from './src/lib/env';
import { loadDatabaseToolEnv } from './scripts/load-db-env';
import './src/server/db/connection';

loadDatabaseToolEnv();

const command = process.argv[2];
const url = command === 'migrate' || command === 'studio'
  ? requireDatabaseUrl('DATABASE_URL_UNPOOLED')
  : loadDatabaseEnv().DATABASE_URL_UNPOOLED;

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
  ...(url && { dbCredentials: { url } }),
});
