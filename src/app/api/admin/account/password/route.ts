import { adminPasswordSchema } from '@/features/admin/auth';
import { changeAdminPassword } from '@/server/admin-auth/service';
import { setAdminSession } from '@/server/admin-auth/session';
import { clientIp } from '@/server/auth/throttle';
import { withRoute } from '@/server/auth/with-route';

export const POST = withRoute(async ({ request, input, user }) => {
  const account = await changeAdminPassword(user.id, input.currentPassword, input.newPassword, clientIp(request));
  await setAdminSession(account, false);
  return new Response(null, { status: 204 });
}, { auth: 'admin', mutating: true, schema: adminPasswordSchema });
