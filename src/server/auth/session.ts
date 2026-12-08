import 'server-only';
import { eq } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { SessionUser } from '@/features/auth/types';
import { loginPath } from '@/features/auth/redirect';
import { authCookieName, loadAuthEnv, secureAuthCookie } from '@/lib/env';
import { users } from '../db/schema';
import { RouteError } from './errors';
import { signSessionToken, verifySessionToken } from './jwt';

type CandidateSession = SessionUser & { cnic: string; mobile: string | null };

const cookieOptions = () => ({ httpOnly: true, secure: secureAuthCookie(), sameSite: 'lax' as const, path: '/' });

export async function setSessionCookie(user: SessionUser, settings = loadAuthEnv(), tokenVersion = 0) {
  const token = await signSessionToken(user, settings, tokenVersion);
  (await cookies()).set(authCookieName(), token, { ...cookieOptions(), maxAge: settings.JWT_EXPIRES_IN });
}

export async function clearSessionCookie() {
  (await cookies()).set(authCookieName(), '', { ...cookieOptions(), maxAge: 0 });
}

export const getSession = cache(async (): Promise<CandidateSession | null> => {
  const token = (await cookies()).get(authCookieName())?.value;
  if (!token) return null;
  const verified = await verifySessionToken(token);
  if (!verified) return null;

  const { db } = await import('../db/client');
  const [user] = await db.select({ id: users.id, email: users.email, fullName: users.fullName, cnic: users.cnic, mobile: users.mobile,
    tokenVersion: users.tokenVersion })
    .from(users).where(eq(users.id, verified.sub)).limit(1);
  if (!user?.cnic) return null;
  if (verified.tv !== user.tokenVersion) {
    try {
      await clearSessionCookie();
    } catch (error) {
      // Server Components can reject stale sessions but cannot write response cookies.
      if (!(error instanceof Error) || !error.message.includes('Cookies can only be modified')) throw error;
    }
    return null;
  }
  return { id: user.id, email: user.email, fullName: user.fullName, cnic: user.cnic, mobile: user.mobile, role: 'user' };
});

export async function requireUser() {
  const user = await getSession();
  if (!user) throw new RouteError(401, 'UNAUTHENTICATED', 'Log in to continue.');
  return user;
}

export async function requirePageUser(next: string) {
  const user = await getSession();
  if (!user) redirect(loginPath(next));
  return user;
}
