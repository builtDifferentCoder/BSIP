import { applicationScript } from '@/features/application/reference.server';
import { withRoute } from '@/server/auth/with-route';

export const GET = withRoute(async () => {
  return new Response(applicationScript(), {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
  });
}, { auth: 'user' });
