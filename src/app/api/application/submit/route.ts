import { withRoute } from '@/server/auth/with-route';
import { applicationWriteSchema } from '@/server/application/request';
import { applicationService } from '@/server/application/service';

export const runtime = 'nodejs';

export const POST = withRoute(async ({ user, input }) => {
  return Response.json({ voucher: await (await applicationService()).submit(user.id, input) }, { status: 201 });
}, { auth: 'user', mutating: true, schema: applicationWriteSchema });
