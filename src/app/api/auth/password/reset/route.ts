import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { resetPasswordSchema } from '@/features/application/schema/auth';
import { loadPasswordResetEnv } from '@/lib/env';
import { setResetCookie } from '@/server/auth/password-reset/cookie';
import { changePasswordWithToken, expiredResetError } from '@/server/auth/password-reset/service';
import { clearSessionCookie } from '@/server/auth/session';
import { withRoute } from '@/server/auth/with-route';

export const POST = withRoute(async ({ input }) => {
  const settings = loadPasswordResetEnv();
  const token = (await cookies()).get(settings.PASSWORD_RESET_COOKIE_NAME)?.value;
  if (!token) throw expiredResetError();

  await changePasswordWithToken(token, input.password);
  await clearSessionCookie();
  const response = NextResponse.json({ ok: true });
  setResetCookie(response, '', settings);
  return response;
}, { auth: 'public', mutating: true, schema: resetPasswordSchema, unexpectedErrorMessage: 'Password reset failed.' });
