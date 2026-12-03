import { adminVoucher } from '@/server/admin/applicants';
import { adminRouteId } from '@/server/admin/request';
import { RouteError } from '@/server/auth/errors';
import { withRoute } from '@/server/auth/with-route';
import { receiptPageImage } from '@/server/cloudinary';

export const GET = withRoute(async ({ request }) => {
  const { db } = await import('@/server/db/client');
  const { voucher } = await adminVoucher(db, adminRouteId(request, 2));
  const unavailable = () => new RouteError(404, 'PREVIEW_UNAVAILABLE', 'The receipt preview is unavailable.');
  if (voucher.receiptFormat !== 'pdf' || !voucher.receiptPublicId || voucher.receiptPublicId.endsWith('.pdf')) throw unavailable();
  const response = await fetch(receiptPageImage(voucher.receiptPublicId), {
    cache: 'no-store', signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok || response.headers.get('content-type') !== 'image/jpeg' || !response.body) throw unavailable();
  return new Response(response.body, { headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' } });
}, { auth: 'admin' });
