import 'server-only';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/client';
import { siteCounters } from '../db/schema';

const homeVisits = 'home_visits';

/** Adds one visit in a single statement, so concurrent visits are never lost. */
export async function addHomeVisit() {
  const [row] = await db.insert(siteCounters).values({ key: homeVisits, count: 1 })
    .onConflictDoUpdate({
      target: siteCounters.key,
      set: { count: sql`${siteCounters.count} + 1`, updatedAt: sql`now()` },
    })
    .returning({ count: siteCounters.count });
  return row.count;
}

export async function readHomeVisits() {
  const [row] = await db.select({ count: siteCounters.count }).from(siteCounters).where(eq(siteCounters.key, homeVisits));
  return row?.count ?? 0;
}
