import 'server-only';
import { RouteError } from './errors';
import { hashPassword } from './password';
import { users } from '../db/schema';

function isDuplicate(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  if ('code' in error && error.code === '23505') return true;
  return error instanceof Error && error.cause !== error && isDuplicate(error.cause);
}

export async function registerUser(input: { email: string; fullName: string; password: string }, rounds: number) {
  const { db } = await import('../db/client');
  const passwordHash = await hashPassword(input.password, rounds);
  try {
    const [user] = await db.insert(users)
      .values({ email: input.email, fullName: input.fullName, passwordHash, role: 'user' })
      .returning({ id: users.id, email: users.email, fullName: users.fullName, role: users.role });
    return user;
  } catch (error) {
    if (isDuplicate(error)) throw new RouteError(409, 'EMAIL_IN_USE', 'An account with this email already exists');
    throw error;
  }
}
