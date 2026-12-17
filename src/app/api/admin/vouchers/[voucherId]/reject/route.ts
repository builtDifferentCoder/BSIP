import { rejectionReasonLabel } from '@/features/admin/reasons';
import { rejectVoucherSchema } from '@/features/admin/rejection';
import { reviewVoucher } from '@/server/admin/applicants';
import { adminRouteId } from '@/server/admin/request';
import { clientIp } from '@/server/auth/throttle';
import { withRoute } from '@/server/auth/with-route';

export const POST = withRoute(async ({ request, user, input }) => {
  const id = adminRouteId(request, 2);
  const { db } = await import('@/server/db/client');
  return Response.json({ voucher: await reviewVoucher(db, id, user.id, clientIp(request), {
    action: 'voucher.reject', reasonCode: input.reasonCode, rejectionReason: rejectionReasonLabel(input),
  }) });
}, { auth: 'admin', mutating: true, schema: rejectVoucherSchema });
