import { clearSessionCookie } from '@/server/auth/session';
import { withRoute } from '@/server/auth/with-route';

export const POST = withRoute(async () => {
  await clearSessionCookie();
  return new Response(null, { status: 204 });
}, { auth: 'public', mutating: true });
