import { compare, getRounds, hash } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import type { Database } from './connection';
import { users } from './schema';

export async function seedAdmin(db: Database, input: { email: string; password: string; rounds: number }) {
  const email = input.email.trim().toLowerCase();
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(users).where(eq(users.email, email)).for('update');
    if (existing?.role === 'admin' && getRounds(existing.passwordHash) === input.rounds
        && await compare(input.password, existing.passwordHash)) {
      return 'unchanged';
    }

    const passwordHash = await hash(input.password, input.rounds);
    await tx.insert(users).values({ email, passwordHash, fullName: 'BASIP Administrator', role: 'admin' })
      .onConflictDoUpdate({ target: users.email, set: { passwordHash, role: 'admin' } });
    return existing ? 'updated' : 'created';
  });
}
