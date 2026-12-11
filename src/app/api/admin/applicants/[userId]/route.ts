import { deleteApplicantSchema } from '@/features/admin/delete-applicant';
import { deleteApplicant } from '@/server/admin/delete-applicant';
import { applicantDetails } from '@/server/admin/applicants';
import { adminRouteId } from '@/server/admin/request';
import { clientIp } from '@/server/auth/throttle';
import { withRoute } from '@/server/auth/with-route';

export const GET = withRoute(async ({ request, user }) => {
  const id = adminRouteId(request);
  const { db } = await import('@/server/db/client');
  return Response.json(await applicantDetails(db, id, user.id, clientIp(request)));
}, { auth: 'admin' });

export const DELETE = withRoute(async ({ request, user, input }) => {
  const id = adminRouteId(request);
  const { db } = await import('@/server/db/client');
  return Response.json(await deleteApplicant(db, id, user.id, clientIp(request), input));
}, { auth: 'admin', mutating: true, schema: deleteApplicantSchema });
