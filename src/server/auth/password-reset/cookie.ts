import 'server-only';
import { loadPasswordResetEnv, secureAuthCookie } from '@/lib/env';
import type { NextResponse } from 'next/server';

export function setResetCookie(response: NextResponse, token: string, settings: ReturnType<typeof loadPasswordResetEnv>) {
  response.cookies.set(settings.PASSWORD_RESET_COOKIE_NAME, token, {
    httpOnly: true, secure: secureAuthCookie(), sameSite: 'strict', path: '/api/auth/password',
    maxAge: token ? settings.PASSWORD_RESET_TOKEN_TTL_MINUTES * 60 : 0,
  });
}
