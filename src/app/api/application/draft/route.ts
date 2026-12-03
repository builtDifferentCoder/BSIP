import { withRoute } from '@/server/auth/with-route';
import { draftWriteSchema } from '@/server/application/request';
import { applicationService } from '@/server/application/service';

export const runtime = 'nodejs';

export const PUT = withRoute(async ({ user, input }) => {
  return Response.json(await (await applicationService()).saveDraft(user.id, input));
}, { auth: 'user', mutating: true, schema: draftWriteSchema });
