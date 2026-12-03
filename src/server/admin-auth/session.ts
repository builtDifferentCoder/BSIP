import 'server-only';
import { eq } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { cache } from 'react';
import type { AdminSession } from '@/features/admin/auth';
import { adminCookieName, loadAdminAuthEnv, secureAuthCookie } from '@/lib/env';
import { admins } from '../db/schema';
import { RouteError } from '../auth/errors';
import { passwordRevision, signAdminToken, verifyAdminToken } from './jwt';

const cookieOptions = () => ({ httpOnly: true, secure: secureAuthCookie(), sameSite: 'strict' as const, path: '/' });

export async function setAdminSession(account: Parameters<typeof signAdminToken>[0], mustChange: boolean) {
  const settings = loadAdminAuthEnv();
  (await cookies()).set(adminCookieName(), await signAdminToken(account, mustChange, settings), {
    ...cookieOptions(), maxAge: settings.ADMIN_JWT_EXPIRES_IN,
  });
}

export async function clearAdminSession() {
  (await cookies()).set(adminCookieName(), '', { ...cookieOptions(), maxAge: 0 });
}

export const getAdminSession = cache(async (): Promise<AdminSession | null> => {
  const token = (await cookies()).get(adminCookieName())?.value;
  if (!token) return null;
  const settings = loadAdminAuthEnv();
  const claims = await verifyAdminToken(token, settings);
  if (!claims) return null;
  const { db } = await import('../db/client');
  const [admin] = await db.select().from(admins).where(eq(admins.id, claims.sub));
  if (!admin || admin.email !== claims.email ||
      passwordRevision(admin.passwordHash, settings.ADMIN_JWT_SECRET) !== claims.revision) return null;
  return {
    id: admin.id, email: admin.email, fullName: admin.fullName, isSuper: admin.isSuper, mustChange: claims.must_change,
  };
});

export async function requireAdmin() {
  const admin = await getAdminSession();
  if (!admin) throw new RouteError(401, 'UNAUTHENTICATED', 'Log in as an admin to continue.');
  return admin;
}
