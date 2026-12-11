import { withRoute } from '@/server/auth/with-route';
import { pendingStorageJobs, processStorageDeletions } from '@/server/storage/pending-deletions';

export const runtime = 'nodejs';

export const POST = withRoute(async () => {
  const { db } = await import('@/server/db/client');
  return Response.json(await processStorageDeletions(db, await pendingStorageJobs(db)));
}, { auth: 'admin', mutating: true });
