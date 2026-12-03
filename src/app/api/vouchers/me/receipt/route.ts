import { z } from 'zod';
import { withRoute } from '@/server/auth/with-route';
import { voucherService } from '@/server/voucher/service';

export const runtime = 'nodejs';

export const POST = withRoute(async ({ user, input }) =>
  Response.json(await (await voucherService()).submitReceipt(user.id, input)),
{ auth: 'user', mutating: true, schema: z.unknown() });
