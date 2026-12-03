import { clearAdminSession } from '@/server/admin-auth/session';
import { withRoute } from '@/server/auth/with-route';

export const POST = withRoute(async () => {
  await clearAdminSession();
  return new Response(null, { status: 204 });
}, { auth: 'admin', mutating: true });
