import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import { migrateTemporaryPostgres } from './temporary-postgres.test-support';

it('backfills draft identities and converts attributable login attempts', async () => {
  const db = new PGlite();
  try {
    await migrateTemporaryPostgres(db, 0, 8);
    await db.exec(`
      INSERT INTO users (email, full_name, password_hash) VALUES
        ('draft@example.invalid', 'Draft Candidate', 'fixture'),
        ('missing@example.invalid', 'Missing CNIC', 'fixture');
      INSERT INTO applications (user_id, data)
      SELECT id, '{"personal":{"cnic":"35202-1234567-1","mobile":"03001234567"}}' FROM users WHERE email = 'draft@example.invalid';
      INSERT INTO login_attempts (email, ip, succeeded) VALUES
        ('draft@example.invalid', 'local', false), ('unknown@example.invalid', 'local', false);
    `);
    await migrateTemporaryPostgres(db, 9);
    expect((await db.query('SELECT cnic FROM users ORDER BY email')).rows).toEqual([{ cnic: '3520212345671' }, { cnic: null }]);
    expect((await db.query('SELECT mobile FROM users ORDER BY email')).rows).toEqual([{ mobile: '03001234567' }, { mobile: null }]);
    expect((await db.query('SELECT cnic FROM applications')).rows).toEqual([{ cnic: '3520212345671' }]);
    expect((await db.query('SELECT cnic FROM login_attempts')).rows).toEqual([{ cnic: '3520212345671' }]);
    expect((await db.query("SELECT is_nullable FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'cnic'")).rows)
      .toEqual([{ is_nullable: 'YES' }]);
  } finally {
    await db.close();
  }
}, 90_000);

it('requires CNIC at the database after a complete backfill', async () => {
  const db = new PGlite();
  try {
    await migrateTemporaryPostgres(db);
    await expect(db.exec("INSERT INTO users (email, full_name, password_hash) VALUES ('missing@example.invalid', 'Candidate', 'fixture')"))
      .rejects.toMatchObject({ code: '23502' });
  } finally { await db.close(); }
}, 90_000);
