import 'server-only';
import { compare } from 'bcryptjs';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { developmentAdminPassword, loadAdminAuthEnv } from '@/lib/env';
import { RouteError } from '../auth/errors';
import { hashPassword, verifyPassword } from '../auth/password';
import { isDuplicate } from '../auth/signup';
import { adminLoginAttempts, admins, users } from '../db/schema';
import { auditLog } from './audit';

export async function loginAdmin(email: string, password: string, ip: string) {
  const settings = loadAdminAuthEnv();
  const { withTransaction } = await import('../db/client');
  const result = await withTransaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'admin:' + email}), hashtext(${ip}))`);
    const windowMs = settings.LOGIN_WINDOW_MINUTES * 60_000;
    const now = new Date();
    const attempts = await tx.select({ at: adminLoginAttempts.createdAt }).from(adminLoginAttempts)
      .where(and(eq(adminLoginAttempts.email, email), eq(adminLoginAttempts.ip, ip), eq(adminLoginAttempts.succeeded, false),
        gte(adminLoginAttempts.createdAt, new Date(now.getTime() - windowMs))))
      .orderBy(desc(adminLoginAttempts.createdAt)).limit(settings.LOGIN_MAX_ATTEMPTS);
    if (attempts.length >= settings.LOGIN_MAX_ATTEMPTS) {
      return { retryAfter: Math.max(1, Math.ceil((attempts.at(-1)!.at.getTime() + windowMs - now.getTime()) / 1_000)) };
    }
    const [account] = await tx.select().from(admins).where(eq(admins.email, email)).for('update');
    const valid = await verifyPassword(password, account?.passwordHash, settings.BCRYPT_ROUNDS);
    await tx.insert(adminLoginAttempts).values({ email, ip, succeeded: valid });
    if (!account || !valid) return null;
    const mustChange = account.isSuper && await compare(developmentAdminPassword, account.passwordHash);
    await tx.update(admins).set({ lastLoginAt: now }).where(eq(admins.id, account.id));
    await auditLog(tx, account.id, 'login', { type: 'admin', id: account.id }, {}, ip);
    return { account, mustChange };
  });
  if (!result) throw new RouteError(401, 'INVALID_CREDENTIALS', 'Email or password is not correct');
  if ('retryAfter' in result) throw new RouteError(429, 'LOGIN_THROTTLED', 'Too many login attempts. Try again later.', {
    'Retry-After': String(result.retryAfter),
  });
  return result;
}

export async function listAdmins() {
  const { db } = await import('../db/client');
  const creator = alias(admins, 'creator');
  return db.select({
    id: admins.id, fullName: admins.fullName, email: admins.email, isSuper: admins.isSuper,
    createdBy: creator.fullName, createdAt: admins.createdAt, lastLoginAt: admins.lastLoginAt,
  }).from(admins).leftJoin(creator, eq(admins.createdBy, creator.id)).orderBy(admins.createdAt, admins.id);
}

export async function createAdmin(actor: string, input: { fullName: string; email: string; password: string }, ip: string) {
  const { withTransaction } = await import('../db/client');
  const passwordHash = await hashPassword(input.password, loadAdminAuthEnv().BCRYPT_ROUNDS);
  try {
    return await withTransaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.email}, 0))`);
      const [candidate] = await tx.select({ id: users.id }).from(users).where(eq(users.email, input.email));
      if (candidate) throw new RouteError(409, 'CANDIDATE_EMAIL', 'This email belongs to a candidate account.');
      const [admin] = await tx.insert(admins).values({
        fullName: input.fullName, email: input.email, passwordHash, createdBy: actor,
      }).returning({ id: admins.id, email: admins.email, fullName: admins.fullName });
      await auditLog(tx, actor, 'admin.create', { type: 'admin', id: admin.id }, {}, ip);
      return admin;
    });
  } catch (error) {
    if (isDuplicate(error)) throw new RouteError(409, 'EMAIL_IN_USE', 'An admin with this email already exists.');
    throw error;
  }
}

export async function changeAdminPassword(actor: string, currentPassword: string, newPassword: string, ip: string) {
  const { withTransaction } = await import('../db/client');
  const { BCRYPT_ROUNDS } = loadAdminAuthEnv();
  return withTransaction(async (tx) => {
    const [admin] = await tx.select().from(admins).where(eq(admins.id, actor)).for('update');
    if (!admin) throw new RouteError(401, 'UNAUTHENTICATED', 'Log in as an admin to continue.');
    if (!await verifyPassword(currentPassword, admin.passwordHash, BCRYPT_ROUNDS)) {
      throw new RouteError(422, 'INVALID_PASSWORD', 'The current password is incorrect.');
    }
    const passwordHash = await hashPassword(newPassword, BCRYPT_ROUNDS);
    await tx.update(admins).set({ passwordHash }).where(eq(admins.id, actor));
    await auditLog(tx, actor, 'admin.password_change', { type: 'admin', id: actor }, {}, ip);
    return { ...admin, passwordHash };
  });
}
