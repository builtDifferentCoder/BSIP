import { RouteError } from '@/server/auth/errors';
import { withRoute } from '@/server/auth/with-route';
import { voucherPdfResponse } from '@/server/voucher/pdf-response';
import { voucherService } from '@/server/voucher/service';

export const runtime = 'nodejs';

export const GET = withRoute(async ({ user }) => {
  const voucher = await (await voucherService()).getMine(user.id, false);
  if (!voucher) throw new RouteError(404, 'VOUCHER_NOT_FOUND', 'No issued voucher was found.');
  return voucherPdfResponse(voucher.view);
}, { auth: 'user' });
