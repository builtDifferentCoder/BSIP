import 'server-only';
import { sql } from 'drizzle-orm';
import type { ApplicantStatus } from '@/features/admin/status-colors';
import { applications, vouchers } from '../db/schema';

export const applicantStatus = sql<ApplicantStatus>`
  CASE WHEN ${applications.status} IS DISTINCT FROM 'submitted' THEN 'not_submitted'
       ELSE coalesce(${vouchers.status}::text, 'pending') END
`;
