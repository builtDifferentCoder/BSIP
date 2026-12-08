import { NextResponse } from 'next/server';
import { verifyIdentitySchema } from '@/features/application/schema/auth';
import { loadPasswordResetEnv } from '@/lib/env';
import { RouteError } from '@/server/auth/errors';
import { setResetCookie } from '@/server/auth/password-reset/cookie';
import { verifyResetIdentity } from '@/server/auth/password-reset/service';
import { clientIp } from '@/server/auth/throttle';
import { withRoute } from '@/server/auth/with-route';

export const POST = withRoute(async ({ request, input }) => {
  const settings = loadPasswordResetEnv();
  const result = await verifyResetIdentity(input, clientIp(request), settings);
  if (result.outcome === 'throttled') {
    throw new RouteError(429, 'RESET_THROTTLED', 'Too many attempts. Please try again later.');
  }
  if (result.outcome === 'invalid') {
    throw new RouteError(400, 'IDENTITY_MISMATCH', 'The CNIC and mobile number do not match our records.');
  }
  const response = NextResponse.json({ ok: true });
  setResetCookie(response, result.token, settings);
  return response;
}, { auth: 'public', mutating: true, schema: verifyIdentitySchema, unexpectedErrorMessage: 'Password verification failed.' });
