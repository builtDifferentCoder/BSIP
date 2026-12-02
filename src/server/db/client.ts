import 'server-only';
import { cacheDatabaseInDevelopment, requireDatabaseUrl } from '@/lib/env';
import { createDatabase, type Transaction } from './connection';

const globalCache = globalThis as typeof globalThis & {
  basipDatabase?: ReturnType<typeof createDatabase>;
};

const development = cacheDatabaseInDevelopment();
const database = (development ? globalCache.basipDatabase : undefined)
  ?? createDatabase(requireDatabaseUrl('DATABASE_URL'));

if (development) globalCache.basipDatabase = database;

export const db = database.db;

export function withTransaction<T>(work: (tx: Transaction) => Promise<T>) {
  return db.transaction(work);
}
