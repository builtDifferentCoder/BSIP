import { loginSchema } from '@/features/application/schema/auth';
import { loginAdmin } from '@/server/admin-auth/service';
import { setAdminSession } from '@/server/admin-auth/session';
import { clientIp } from '@/server/auth/throttle';
import { withRoute } from '@/server/auth/with-route';

export const POST = withRoute(async ({ request, input }) => {
  const { account, mustChange } = await loginAdmin(input.email, input.password, clientIp(request));
  await setAdminSession(account, mustChange);
  const { id, email, fullName, isSuper } = account;
  return Response.json({ admin: { id, email, fullName, isSuper, mustChange } });
}, { auth: 'public', mutating: true, schema: loginSchema });
