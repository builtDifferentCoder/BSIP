import { adminCreateSchema } from '@/features/admin/auth';
import { createAdmin, listAdmins } from '@/server/admin-auth/service';
import { clientIp } from '@/server/auth/throttle';
import { withRoute } from '@/server/auth/with-route';

export const GET = withRoute(async () => Response.json({ admins: await listAdmins() }), { auth: 'admin' });

export const POST = withRoute(async ({ request, input, user }) => {
  return Response.json({ admin: await createAdmin(user.id, input, clientIp(request)) }, { status: 201 });
}, { auth: 'admin', mutating: true, schema: adminCreateSchema });
