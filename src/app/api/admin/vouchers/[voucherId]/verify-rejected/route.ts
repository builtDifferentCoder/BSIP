import { z } from 'zod';
import { reviewVoucher } from '@/server/admin/applicants';
import { adminRouteId } from '@/server/admin/request';
import { clientIp } from '@/server/auth/throttle';
import { withRoute } from '@/server/auth/with-route';

export const POST = withRoute(async ({ request, user }) => {
  const id = adminRouteId(request, 2);
  const { db } = await import('@/server/db/client');
  return Response.json({ voucher: await reviewVoucher(db, id, user.id, clientIp(request), { action: 'voucher.verify_rejected' }) });
}, { auth: 'admin', mutating: true, schema: z.strictObject({}) });
