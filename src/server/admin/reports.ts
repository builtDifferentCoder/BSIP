import 'server-only';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { buildReports, reportScope, type Filters, type ReportName } from '@/features/admin/reports';
import type { PostLicenceStreams } from '@/features/application/data/post-streams';
import { publicEnv } from '@/lib/env';
import type { Database } from '../db/connection';
import { applications, users, vouchers } from '../db/schema';
import { cnic, fullName, mobile, ownedVoucher, posts } from './applicants';

export function reportConditions(scope: ReturnType<typeof reportScope>) {
  return and(
    scope.submitted ? isNotNull(applications.submittedAt) : undefined,
    scope.paid ? eq(vouchers.status, 'verified') : undefined,
    scope.unpaid ? sql`${vouchers.status} is distinct from ${'verified'}` : undefined,
    scope.rejected ? eq(vouchers.status, 'rejected') : undefined,
    scope.matchingKeys.length ? sql`${posts} && ARRAY[${sql.join(scope.matchingKeys.map(key => sql`${key}`), sql`, `)}]::text[]` : sql`false`,
    scope.minimumPosts === 2 ? sql`cardinality(${posts}) >= 2` : undefined,
  );
}

type ReportView = 'screen' | ReportName;

export function reportQuery(db: Pick<Database, 'select'>, scope: ReturnType<typeof reportScope>, view: ReportView) {
  const summary = view === 'categories' || view === 'centres';
  return db.select({
    posts, streams: sql<PostLicenceStreams | null>`${applications.data}->'postLicenceStreams'`,
    centre: sql<string | null>`coalesce(${applications.testCentre}, ${applications.data}->>'testCenter')`,
    fee: sql<number>`coalesce(${vouchers.feePerPost}, ${applications.feePerPost}, ${publicEnv.NEXT_PUBLIC_FEE_PER_POST})`,
    submittedAt: applications.submittedAt, status: vouchers.status,
    name: summary ? sql<string>`''` : fullName,
    mobile: summary ? sql<null>`null` : sql<string | null>`coalesce(nullif(btrim(${mobile}), ''), ${users.mobile})`,
    cnic: summary ? sql<null>`null` : view === 'multiple-posts' ? cnic :
      sql<string | null>`'*********' || right(regexp_replace(${cnic}, '[^0-9]', '', 'g'), 4)`,
  }).from(applications).innerJoin(users, eq(users.id, applications.userId))
    .leftJoin(vouchers, ownedVoucher).where(reportConditions(scope)).orderBy(applications.id);
}

export async function loadReports(db: Pick<Database, 'select'>, filters: Filters, view: ReportView) {
  const scope = reportScope(view === 'multiple-posts' ? { ...filters, multiple: '1' } : filters);
  const rows = await reportQuery(db, scope, view);
  return buildReports(rows, scope);
}
