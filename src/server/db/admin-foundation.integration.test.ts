import { randomUUID } from 'node:crypto';
import { hash, compare } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { requireDatabaseUrl } from '../../lib/env';
import { createDatabase } from './connection';
import { admins, users } from './schema';
import { seedAdmin } from './seed';

it('seeds staff separately and preserves a changed password on reseed', async () => {
  const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL_TEST'));
  const email = `seed-${randomUUID()}@example.invalid`;
  try {
    const input = { email, fullName: 'Seed admin', password: 'superadmin', rounds: 4, production: false };
    await expect(seedAdmin(db, input)).resolves.toBe('created');
    await db.update(admins).set({ passwordHash: await hash('changed123', 4) }).where(eq(admins.email, email));
    await expect(seedAdmin(db, input)).resolves.toBe('unchanged');
    const [admin] = await db.select().from(admins).where(eq(admins.email, email));
    expect(admin.isSuper).toBe(true);
    await expect(compare('changed123', admin.passwordHash)).resolves.toBe(true);
    expect(await db.select().from(users).where(eq(users.email, email))).toEqual([]);
  } finally {
    await db.delete(admins).where(eq(admins.email, email));
    await pool.end();
  }
});
