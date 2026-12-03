import { applicantDetails } from '@/server/admin/applicants';
import { adminRouteId } from '@/server/admin/request';
import { clientIp } from '@/server/auth/throttle';
import { withRoute } from '@/server/auth/with-route';

export const GET = withRoute(async ({ request, user }) => {
  const id = adminRouteId(request);
  const { db } = await import('@/server/db/client');
  return Response.json(await applicantDetails(db, id, user.id, clientIp(request)));
}, { auth: 'admin' });
