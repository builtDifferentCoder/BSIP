import { loginSchema } from '@/features/application/schema/auth';
import { loadAuthEnv } from '@/lib/env';
import { RouteError } from '@/server/auth/errors';
import { setSessionCookie } from '@/server/auth/session';
import { verifyLogin } from '@/server/auth/throttle';
import { withRoute } from '@/server/auth/with-route';

export const POST = withRoute(async ({ request, input }) => {
  const settings = loadAuthEnv();
  const result = await verifyLogin(request, input, settings);
  if (result.outcome === 'throttled') {
    throw new RouteError(429, 'LOGIN_THROTTLED', 'Too many login attempts. Try again later.', {
      'Retry-After': String(result.retryAfter),
    });
  }
  if (result.outcome === 'invalid') {
    throw new RouteError(401, 'INVALID_CREDENTIALS', 'CNIC or password is not correct');
  }
  await setSessionCookie(result.user, settings, result.tokenVersion);
  return Response.json({ user: result.user });
}, { auth: 'public', mutating: true, schema: loginSchema });
