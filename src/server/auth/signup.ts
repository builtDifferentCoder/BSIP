import 'server-only';
import { eq, sql } from 'drizzle-orm';
import { RouteError } from './errors';
import { hashPassword } from './password';
import { admins, users } from '../db/schema';

export function isDuplicate(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  if ('code' in error && error.code === '23505') return true;
  return error instanceof Error && error.cause !== error && isDuplicate(error.cause);
}

function uniqueConstraint(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  if ('code' in error && error.code === '23505' && 'constraint' in error && typeof error.constraint === 'string') return error.constraint;
  return error instanceof Error && error.cause !== error ? uniqueConstraint(error.cause) : undefined;
}

export async function registerUser(input: { cnic: string; mobile: string; email: string; fullName: string; password: string }, rounds: number) {
  const { withTransaction } = await import('../db/client');
  const passwordHash = await hashPassword(input.password, rounds);
  try {
    return await withTransaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.email}, 0))`);
      const [staff] = await tx.select({ id: admins.id }).from(admins).where(eq(admins.email, input.email));
      if (staff) throw new RouteError(409, 'EMAIL_IN_USE', 'An account with this email already exists');
      const [user] = await tx.insert(users)
        .values({ cnic: input.cnic, mobile: input.mobile, email: input.email, fullName: input.fullName, passwordHash })
        .returning({ id: users.id, email: users.email, fullName: users.fullName });
      return { ...user, role: 'user' as const };
    });
  } catch (error) {
    const constraint = uniqueConstraint(error);
    if (constraint === 'users_cnic_unique') {
      throw new RouteError(409, 'CNIC_IN_USE', 'An account with this CNIC already exists. Log in instead.');
    }
    if (constraint === 'users_email_unique') throw new RouteError(409, 'EMAIL_IN_USE', 'An account with this email already exists');
    throw error;
  }
}
