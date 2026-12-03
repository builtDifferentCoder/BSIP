import { applicantQuery } from '@/features/admin/applicants';
import { listApplicants } from '@/server/admin/applicants';
import { RouteError } from '@/server/auth/errors';
import { withRoute } from '@/server/auth/with-route';

export const GET = withRoute(async ({ request }) => {
  const query = applicantQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) throw new RouteError(422, 'INVALID_FILTER', 'Check the applicant filters.');
  const { db } = await import('@/server/db/client');
  return Response.json(await listApplicants(db, query.data));
}, { auth: 'admin' });
