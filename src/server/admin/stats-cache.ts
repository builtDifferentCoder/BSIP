import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';
import type { StatsQuery } from '@/features/admin/stats';
import { loadStats } from './stats';

const tag = 'admin-dashboard-statistics';

export const getStats = unstable_cache(async (query: StatsQuery) => {
  const { db } = await import('../db/client');
  return loadStats(db, query);
}, [tag], { revalidate: 60, tags: [tag] });

export function refreshStats() {
  revalidateTag(tag, { expire: 0 });
}
