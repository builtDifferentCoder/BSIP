import 'server-only';
import { sql } from 'drizzle-orm';
import type { ApplicantStatus } from '@/features/admin/status-colors';
import { applications, vouchers } from '../db/schema';

export const applicantStatus = sql<ApplicantStatus>`
  CASE WHEN ${applications.status} IS DISTINCT FROM 'submitted' THEN 'not_submitted'
       ELSE coalesce(${vouchers.status}::text, 'pending') END
`;

// Pending is the remainder of submitted applications after the receipt statuses.
export const overallApplicantStatus = sql`
  SELECT
    (SELECT count(*) FROM users) AS registered,
    (SELECT count(*) FROM applications WHERE status = 'submitted') AS submitted,
    count(*) FILTER (WHERE vouchers.status = 'unverified') AS unverified,
    count(*) FILTER (WHERE vouchers.status = 'verified') AS verified,
    count(*) FILTER (WHERE vouchers.status = 'rejected') AS rejected
  FROM vouchers
  JOIN applications ON applications.id = vouchers.application_id AND applications.user_id = vouchers.user_id
  WHERE applications.status = 'submitted' AND vouchers.status IN ('unverified', 'verified', 'rejected')
`;
