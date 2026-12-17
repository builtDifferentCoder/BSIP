import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';
import type { StatsQuery } from '@/features/admin/stats';
import { loadStats } from './stats';

const tag = 'admin-dashboard-statistics';

// Change the key when the result shape changes, so a deployment never reads entries cached by the previous one.
export const getStats = unstable_cache(async (query: StatsQuery) => {
  const { db } = await import('../db/client');
  return loadStats(db, query);
}, [tag, 'post-receipts'], { revalidate: 60, tags: [tag] });

export function refreshStats() {
  revalidateTag(tag, { expire: 0 });
}
