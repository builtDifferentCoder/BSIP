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

export async function setSessionCookie(user: SessionUser, settings = loadAuthEnv()) {
  const token = await signSessionToken(user, settings);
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
  const [user] = await db.select({ id: users.id, email: users.email, fullName: users.fullName, cnic: users.cnic, mobile: users.mobile })
    .from(users).where(eq(users.id, verified.sub)).limit(1);
  return user?.cnic ? { ...user, cnic: user.cnic, role: 'user' } : null;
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
