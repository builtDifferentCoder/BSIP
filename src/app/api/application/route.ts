import { withRoute } from '@/server/auth/with-route';
import { applicationWriteSchema } from '@/server/application/request';
import { applicationService } from '@/server/application/service';

export const runtime = 'nodejs';

export const GET = withRoute(async ({ user }) => {
  return Response.json(await (await applicationService()).getMine(user.id));
}, { auth: 'user' });

export const PATCH = withRoute(async ({ user, input }) => {
  return Response.json(await (await applicationService()).updateSubmitted(user.id, input));
}, { auth: 'user', mutating: true, schema: applicationWriteSchema });
