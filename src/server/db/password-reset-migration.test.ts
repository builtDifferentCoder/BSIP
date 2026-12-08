import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import { migrateTemporaryPostgres } from './temporary-postgres.test-support';

it('upgrades the prototype reset schema while preserving account revisions and attempt history', async () => {
  const db = new PGlite();
  try {
    await migrateTemporaryPostgres(db, 0, 13);
    await db.exec(`
      CREATE TABLE password_reset_attempts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email_normalized text NOT NULL,
        ip text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX password_reset_attempts_ip_created_idx ON password_reset_attempts (ip, created_at);
      CREATE TABLE password_reset_tokens (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash char(64) NOT NULL UNIQUE, expires_at timestamptz NOT NULL, used_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(), request_ip text NOT NULL
      );
      ALTER TABLE users ADD COLUMN token_version integer NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN password_changed_at timestamptz;
      INSERT INTO users (email, cnic, full_name, password_hash, token_version)
        VALUES ('fixture@example.invalid', '3520212345671', 'Fixture Candidate', 'fixture', 3);
      INSERT INTO password_reset_attempts (email_normalized, ip) VALUES ('fixture@example.invalid', '192.0.2.1');
      INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, request_ip)
        SELECT id, repeat('a', 64), now() + interval '10 minutes', '192.0.2.1' FROM users;
    `);

    await migrateTemporaryPostgres(db, 14);
    await db.exec(`
      INSERT INTO password_reset_attempts (cnic, ip, succeeded) VALUES ('3520212345671', '192.0.2.2', false);
    `);
    expect((await db.query('SELECT cnic, succeeded, throttled FROM password_reset_attempts')).rows)
      .toEqual([{ cnic: '3520212345671', succeeded: false, throttled: false }]);
    expect((await db.query('SELECT count(*)::int AS count FROM legacy_password_reset_attempts')).rows).toEqual([{ count: 1 }]);
    expect((await db.query('SELECT used_at IS NOT NULL AS revoked FROM password_reset_tokens')).rows).toEqual([{ revoked: true }]);
    expect((await db.query('SELECT token_version FROM users')).rows).toEqual([{ token_version: 3 }]);
  } finally {
    await db.close();
  }
}, 60_000);
