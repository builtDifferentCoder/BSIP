import { adminReceipt, adminVoucher } from '@/server/admin/applicants';
import { adminRouteId } from '@/server/admin/request';
import { RouteError } from '@/server/auth/errors';
import { withRoute } from '@/server/auth/with-route';

export const GET = withRoute(async ({ request }) => {
  const { db } = await import('@/server/db/client');
  const { voucher } = await adminVoucher(db, adminRouteId(request, 2));
  const receipt = await adminReceipt(voucher);
  if (!receipt) throw new RouteError(404, 'RECEIPT_NOT_FOUND', 'No receipt was uploaded for this voucher.');
  return Response.json({ receipt });
}, { auth: 'admin' });
