import { createHash } from 'node:crypto';
import { z } from 'zod';
import { loadDatabaseToolEnv } from './load-db-env';

function legacyRemoval(env: ReturnType<typeof loadDatabaseToolEnv>) {
  const { LEGACY_CLOUDINARY_CLOUD_NAME: cloud, LEGACY_CLOUDINARY_API_KEY: apiKey, LEGACY_CLOUDINARY_API_SECRET: secret } = env;
  if (!cloud || !/^[\w-]+$/.test(cloud) || !apiKey || !secret) return undefined;
  return async (storageKey: string) => {
    // Legacy imports kept authenticated image and raw public IDs in the same column.
    for (const resource of ['image', 'raw']) {
      const params = new URLSearchParams({
        invalidate: 'true', public_id: storageKey, timestamp: String(Math.floor(Date.now() / 1000)), type: 'authenticated',
      });
      const payload = [...params].map(([name, value]) => name + '=' + value).join('&');
      params.set('signature', createHash('sha1').update(payload + secret).digest('hex'));
      params.set('api_key', apiKey);
      const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${resource}/destroy`, {
        method: 'POST', body: params, redirect: 'error', signal: AbortSignal.timeout(8_000),
      });
      const result = response.ok && z.object({ result: z.enum(['ok', 'not found']) }).safeParse(await response.json());
      if (!result || !result.success) throw new Error('Legacy storage did not confirm removal.');
    }
  };
}

async function main() {
  const [mode = '--dry-run', ...extra] = process.argv.slice(2);
  if (extra.length || !['--dry-run', '--apply'].includes(mode)) throw new Error('Use --dry-run or --apply.');
  const env = loadDatabaseToolEnv();
  const { requireDatabaseUrl } = await import('../src/lib/env');
  const { createDatabase } = await import('../src/server/db/connection');
  const { pendingStorageJobs, processStorageDeletions } = await import('../src/server/storage/pending-deletions');
  const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL_UNPOOLED'));
  try {
    const jobs = await pendingStorageJobs(db);
    if (mode === '--dry-run') {
      const legacy = jobs.filter(({ provider }) => provider === 'cloudinary').length;
      console.log(`Dry run: ${jobs.length} queued file(s) in this batch, including ${legacy} legacy file(s).`);
      return;
    }
    const { deleted, filesPending } = await processStorageDeletions(db, jobs, legacyRemoval(env));
    console.log(`${deleted} removed, ${filesPending} still queued in this batch.`);
    if (filesPending) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void main().catch(() => {
  console.error('Storage retry failed. Check the arguments, configuration and database schema.');
  process.exitCode = 1;
});
