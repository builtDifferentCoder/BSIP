import { after } from 'next/server';
import { withRoute } from '@/server/auth/with-route';
import { applicationWriteSchema } from '@/server/application/request';
import { applicationService } from '@/server/application/service';

export const runtime = 'nodejs';

export const GET = withRoute(async ({ user }) => {
  const service = await applicationService();
  const response = await service.getMine(user.id);
  after(() => service.retryAssetDeletions(user.id));
  return Response.json(response);
}, { auth: 'user' });

export const PATCH = withRoute(async ({ user, input }) => {
  return Response.json(await (await applicationService()).updateSubmitted(user.id, input));
}, { auth: 'user', mutating: true, schema: applicationWriteSchema });
