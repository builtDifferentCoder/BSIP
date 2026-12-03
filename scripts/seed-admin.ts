import { loadDatabaseToolEnv } from './load-db-env';
import { isProductionDeployment, loadAdminSeedEnv, requireDatabaseUrl } from '../src/lib/env';
import { createDatabase } from '../src/server/db/connection';
import { seedAdmin, validateSeedPassword } from '../src/server/db/seed';

async function main() {
  let settings: ReturnType<typeof loadAdminSeedEnv>;
  let url: string;
  try {
    loadDatabaseToolEnv();
    settings = loadAdminSeedEnv();
    validateSeedPassword(settings.ADMIN_SEED_PASSWORD, isProductionDeployment());
    url = requireDatabaseUrl('DATABASE_URL');
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Could not configure the admin seed.');
    process.exitCode = 1;
    return;
  }

  const { db, pool } = createDatabase(url);
  try {
    const result = await seedAdmin(db, {
      email: settings.ADMIN_SEED_EMAIL,
      password: settings.ADMIN_SEED_PASSWORD,
      fullName: settings.ADMIN_SEED_NAME,
      production: isProductionDeployment(),
      rounds: settings.BCRYPT_ROUNDS,
    });
    console.info(`Admin seed: ${result}.`);
  } catch {
    console.error('Admin seed failed. Check the database connection and apply the migrations first.');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void main();
