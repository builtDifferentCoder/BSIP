import 'server-only';
import type { VoucherView } from './build';
import { renderVoucherPdf } from './pdf';

export async function voucherPdfResponse(view: VoucherView) {
  const buffer = await renderVoucherPdf(view);
  const safeName = view.voucherNo.replace(/[^a-zA-Z0-9._-]/g, '_') + '.pdf';
  return new Response(Uint8Array.from(buffer), { headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="' + safeName + '"',
  } });
}
