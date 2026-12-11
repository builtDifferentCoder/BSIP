import 'server-only';
import { eq, sql } from 'drizzle-orm';
import type { Database } from '../db/connection';
import { pendingStorageDeletions } from '../db/schema';
import { deleteObject } from './r2';

type StorageJob = typeof pendingStorageDeletions.$inferSelect;
export const storageDeleteBatchSize = 200;

export function pendingStorageJobs(db: Database) {
  return db.select().from(pendingStorageDeletions)
    .orderBy(pendingStorageDeletions.attempts, pendingStorageDeletions.createdAt, pendingStorageDeletions.id)
    .limit(storageDeleteBatchSize);
}

async function removeFromR2(job: StorageJob) {
  await deleteObject(job.storageKey, AbortSignal.timeout(8_000));
}

export async function processStorageDeletions(db: Database, jobs: StorageJob[], removeLegacy?: (key: string) => Promise<void>) {
  async function process(job: StorageJob) {
    let message: string | undefined;
    try {
      if (job.provider === 'r2') await removeFromR2(job);
      else if (removeLegacy) await removeLegacy(job.storageKey);
      else message = 'Legacy storage requires the offline retry script.';
    } catch {
      message = 'Storage provider could not remove the object.';
    }
    try {
      if (message) {
        await db.update(pendingStorageDeletions).set({
          attempts: sql`${pendingStorageDeletions.attempts} + 1`, lastError: message,
        }).where(eq(pendingStorageDeletions.id, job.id));
        return false;
      }
      await db.delete(pendingStorageDeletions).where(eq(pendingStorageDeletions.id, job.id));
      return true;
    } catch {
      // Removing an already deleted object is safe on retry.
      return false;
    }
  }
  let deleted = 0;
  for (let start = 0; start < jobs.length; start += 12) {
    const results = await Promise.all(jobs.slice(start, start + 12).map(process));
    deleted += results.filter(Boolean).length;
  }
  return { processed: jobs.length, deleted, filesPending: jobs.length - deleted };
}
