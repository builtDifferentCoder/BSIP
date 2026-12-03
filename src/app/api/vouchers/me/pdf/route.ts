import { RouteError } from '@/server/auth/errors';
import { withRoute } from '@/server/auth/with-route';
import { renderVoucherPdf } from '@/server/voucher/pdf';
import { voucherService } from '@/server/voucher/service';

export const runtime = 'nodejs';

export const GET = withRoute(async ({ user }) => {
  const voucher = await (await voucherService()).getMine(user.id, false);
  if (!voucher) throw new RouteError(404, 'VOUCHER_NOT_FOUND', 'No issued voucher was found.');
  const buffer = await renderVoucherPdf(voucher.view);
  const safeName = voucher.view.voucherNo.replace(/[^a-zA-Z0-9._-]/g, '_') + '.pdf';
  return new Response(Uint8Array.from(buffer), { headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="' + safeName + '"',
  } });
}, { auth: 'user' });
