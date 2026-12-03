import { hash } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { developmentAdminPassword } from '../../lib/env';
import type { Database, Transaction } from './connection';
import { admins } from './schema';

export function validateSeedPassword(password: string, production: boolean) {
  if (production && (password === developmentAdminPassword || password.length < 12)) {
    throw new Error('Production seeding requires a non-default password of at least 12 characters.');
  }
}

export async function seedAdmin(db: Database | Transaction, input: {
  email: string; fullName: string; password: string; rounds: number; production: boolean;
}) {
  validateSeedPassword(input.password, input.production);
  const email = input.email.trim().toLowerCase();
  const [existing] = await db.select({ id: admins.id }).from(admins).where(eq(admins.email, email));
  if (existing) return 'unchanged';
  const passwordHash = await hash(input.password, input.rounds);
  const inserted = await db.insert(admins).values({ email, passwordHash, fullName: input.fullName, isSuper: true })
    .onConflictDoNothing({ target: admins.email }).returning({ id: admins.id });
  return inserted.length ? 'created' : 'unchanged';
}
