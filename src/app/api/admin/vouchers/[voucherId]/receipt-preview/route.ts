import { adminReceipt, adminVoucher } from '@/server/admin/applicants';
import { adminRouteId } from '@/server/admin/request';
import { RouteError } from '@/server/auth/errors';
import { withRoute } from '@/server/auth/with-route';
import { receiptPageImage } from '@/server/cloudinary';

export const GET = withRoute(async ({ request }) => {
  const { db } = await import('@/server/db/client');
  const { voucher } = await adminVoucher(db, adminRouteId(request, 2));
  const unavailable = () => new RouteError(404, 'PREVIEW_UNAVAILABLE', 'The receipt preview is unavailable.');
  if (voucher.receiptFormat !== 'pdf' || !voucher.receiptPublicId) throw unavailable();
  const receipt = adminReceipt(voucher);
  if (!receipt) throw unavailable();
  const original = new URL(request.url).searchParams.get('original') === '1';
  if (!original && receipt.resourceType !== 'image') throw unavailable();
  const contentType = original ? 'application/pdf' : 'image/jpeg';
  const response = await fetch(original ? receipt.viewUrl : receiptPageImage(voucher.receiptPublicId), {
    cache: 'no-store', signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok || response.headers.get('content-type') ?.split(';')[0] !== contentType || !response.body) throw unavailable();
  return new Response(response.body, { headers: { 'Content-Type': contentType, 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff' } });
}, { auth: 'admin' });
