import 'server-only';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { isIP } from 'node:net';
import { isVercelRuntime, type loadAuthEnv } from '@/lib/env';
import { loginAttempts, users } from '../db/schema';
import { verifyPassword } from './password';

export function clientIp(request: Request) {
  const address = isVercelRuntime() ? request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() : undefined;
  return address && isIP(address) ? address : 'local';
}

export async function verifyLogin(
  request: Request, credentials: { email: string; password: string }, settings: ReturnType<typeof loadAuthEnv>,
) {
  const { withTransaction } = await import('../db/client');
  const { email, password } = credentials;
  const ip = clientIp(request);
  const windowMs = settings.LOGIN_WINDOW_MINUTES * 60_000;

  return withTransaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${email}), hashtext(${ip}))`);
    const now = Date.now();
    const insertAttempt = (succeeded: boolean) => tx.insert(loginAttempts).values({ email, ip, succeeded });
    const recentFailures = await tx.select({ createdAt: loginAttempts.createdAt }).from(loginAttempts)
      .where(and(eq(loginAttempts.email, email), eq(loginAttempts.ip, ip), eq(loginAttempts.succeeded, false),
        gte(loginAttempts.createdAt, new Date(now - windowMs))))
      .orderBy(desc(loginAttempts.createdAt)).limit(settings.LOGIN_MAX_ATTEMPTS);

    if (recentFailures.length >= settings.LOGIN_MAX_ATTEMPTS) {
      await insertAttempt(false);
      const oldest = recentFailures[recentFailures.length - 2]?.createdAt.getTime() ?? now;
      return { outcome: 'throttled' as const, retryAfter: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
    }

    const [account] = await tx.select().from(users).where(eq(users.email, email)).limit(1);
    const matches = await verifyPassword(password, account?.passwordHash, settings.BCRYPT_ROUNDS);
    await insertAttempt(matches);
    if (!matches || !account) return { outcome: 'invalid' as const };
    const { id, fullName } = account;
    return { outcome: 'valid' as const, user: { id, email, fullName, role: 'user' as const } };
  });
}
