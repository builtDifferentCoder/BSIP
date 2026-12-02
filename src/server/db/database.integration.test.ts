import { requireDatabaseUrl } from '../../lib/env';
import { createDatabase } from './connection';
import { databaseContract } from './database-contract.test-support';

databaseContract(async () => {
  const { pool } = createDatabase(requireDatabaseUrl('DATABASE_URL_TEST'));
  try {
    const client = await pool.connect();
    return {
      query: (statement, parameters) => client.query<Record<string, unknown>>(statement, parameters),
      close: async () => { client.release(); await pool.end(); },
    };
  } catch {
    await pool.end();
    throw new Error('Could not connect to the isolated Neon test branch.');
  }
});
