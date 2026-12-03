import { adminVoucher } from '@/server/admin/applicants';
import { adminRouteId } from '@/server/admin/request';
import { withRoute } from '@/server/auth/with-route';
import { buildVoucherView } from '@/server/voucher/build';
import { voucherPdfResponse } from '@/server/voucher/pdf-response';

export const runtime = 'nodejs';

export const GET = withRoute(async ({ request }) => {
  const { db } = await import('@/server/db/client');
  const row = await adminVoucher(db, adminRouteId(request, 2));
  return voucherPdfResponse(buildVoucherView(row.voucher, row));
}, { auth: 'admin' });
