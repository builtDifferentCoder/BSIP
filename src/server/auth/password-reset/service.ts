import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, gt, gte, isNull, sql } from 'drizzle-orm';
import { expiredPasswordReset, resetMobileSchema } from '@/features/application/schema/auth';
import type { loadPasswordResetEnv } from '@/lib/env';
import { passwordResetAttempts, passwordResetTokens, users } from '../../db/schema';
import { RouteError } from '../errors';
import { hashPassword } from '../password';

type Settings = ReturnType<typeof loadPasswordResetEnv>;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const dummyMobile = Buffer.alloc(11);

export const expiredResetError = () => new RouteError(400, 'RESET_EXPIRED', expiredPasswordReset);

export async function verifyResetIdentity(
  { cnic, mobile }: { cnic: string; mobile: string }, ip: string, settings: Settings,
) {
  const { withTransaction } = await import('../../db/client');
  return withTransaction(async (tx) => {
    // Serialize both limits independently so concurrent requests cannot race either count.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('password-reset IP'), hashtext(${ip}))`);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('password-reset CNIC'), hashtext(${cnic}))`);
    const recent = gte(passwordResetAttempts.createdAt, new Date(Date.now() - settings.PASSWORD_RESET_WINDOW_MINUTES * 60_000));
    const ipAttempts = await tx.select({ id: passwordResetAttempts.id }).from(passwordResetAttempts)
      .where(and(eq(passwordResetAttempts.ip, ip), recent)).limit(settings.PASSWORD_RESET_MAX_PER_IP);
    const cnicFailures = await tx.select({ id: passwordResetAttempts.id }).from(passwordResetAttempts)
      .where(and(eq(passwordResetAttempts.cnic, cnic), eq(passwordResetAttempts.succeeded, false),
        eq(passwordResetAttempts.throttled, false), recent)).limit(settings.PASSWORD_RESET_MAX_PER_CNIC);
    if (ipAttempts.length >= settings.PASSWORD_RESET_MAX_PER_IP || cnicFailures.length >= settings.PASSWORD_RESET_MAX_PER_CNIC) {
      await tx.insert(passwordResetAttempts).values({ cnic, ip, succeeded: false, throttled: true });
      return { outcome: 'throttled' as const };
    }

    const [account] = await tx.select({ id: users.id, mobile: users.mobile }).from(users)
      .where(eq(users.cnic, cnic)).for('update');
    const storedMobile = resetMobileSchema.safeParse(account?.mobile ?? '').data;
    const matches = timingSafeEqual(Buffer.from(mobile), storedMobile ? Buffer.from(storedMobile) : dummyMobile);
    const succeeded = matches && storedMobile !== undefined;
    await tx.insert(passwordResetAttempts).values({ cnic, ip, succeeded });
    if (!account || !succeeded) return { outcome: 'invalid' as const };

    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    await tx.update(passwordResetTokens).set({ usedAt: now })
      .where(and(eq(passwordResetTokens.userId, account.id), isNull(passwordResetTokens.usedAt)));
    await tx.insert(passwordResetTokens).values({
      userId: account.id, tokenHash: digest(token), requestIp: ip,
      expiresAt: new Date(now.getTime() + settings.PASSWORD_RESET_TOKEN_TTL_MINUTES * 60_000),
    });
    return { outcome: 'verified' as const, token };
  });
}

export async function changePasswordWithToken(token: string, password: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw expiredResetError();
  const { withTransaction } = await import('../../db/client');
  const tokenHash = digest(token);
  await withTransaction(async (tx) => {
    // Issuance and redemption both lock the user before updating tokens.
    const [owner] = await tx.select({ id: users.id }).from(passwordResetTokens)
      .innerJoin(users, eq(users.id, passwordResetTokens.userId))
      .where(eq(passwordResetTokens.tokenHash, tokenHash)).for('update', { of: users });
    if (!owner) throw expiredResetError();
    const now = new Date();
    const [claimed] = await tx.update(passwordResetTokens).set({ usedAt: now })
      .where(and(eq(passwordResetTokens.tokenHash, tokenHash), isNull(passwordResetTokens.usedAt), gt(passwordResetTokens.expiresAt, now)))
      .returning({ userId: passwordResetTokens.userId });
    if (!claimed) throw expiredResetError();

    await tx.update(users).set({
      passwordHash: await hashPassword(password),
      tokenVersion: sql`${users.tokenVersion} + 1`, passwordChangedAt: now, updatedAt: now,
    }).where(eq(users.id, claimed.userId));
    await tx.update(passwordResetTokens).set({ usedAt: now })
      .where(and(eq(passwordResetTokens.userId, claimed.userId), isNull(passwordResetTokens.usedAt)));
  });
}
