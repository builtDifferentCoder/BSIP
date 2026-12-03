import { withRoute } from '@/server/auth/with-route';
import { signUploadSchema } from '@/server/application/request';
import { applicationService } from '@/server/application/service';

export const runtime = 'nodejs';

export const POST = withRoute(async ({ user, input }) => {
  return Response.json(await (await applicationService()).issueUpload(user.id, input));
}, { auth: 'user', mutating: true, schema: signUploadSchema });
