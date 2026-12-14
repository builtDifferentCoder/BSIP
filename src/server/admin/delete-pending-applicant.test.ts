import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { readFile } from 'node:fs/promises';
import { afterEach, expect, it, vi } from 'vitest';
import { DELETE as remove } from '@/app/api/admin/applicants/[userId]/route';
import { adminCookieName, loadAdminAuthEnv, publicEnv } from '@/lib/env';
import { signAdminToken } from '../admin-auth/jwt';
import { admins, users } from '../db/schema';
import { migrateTemporaryPostgres } from '../db/temporary-postgres.test-support';

const { jar, removeObject } = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  removeObject: vi.fn<(key: string) => Promise<void>>(),
}));
let database: PgliteDatabase;
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => ({ value: jar.get(name) }) }) }));
vi.mock('../db/client', () => ({ get db() { return database; } }));
vi.mock('../storage/r2', () => ({ deleteObject: removeObject }));

const origin = new URL(publicEnv.NEXT_PUBLIC_APP_URL).origin;
const cnic = '8230381460003';
const body = { reasonCode: 'FEE_NOT_PAID', confirmCnic: '82303-8146000-3' };
const ownedTables = ['users', 'applications', 'vouchers', 'application_documents', 'application_edits',
  'password_reset_tokens', 'pending_asset_deletions', 'login_attempts', 'password_reset_attempts'];

function deletion(id: string) {
  return remove(new Request(origin + '/api/admin/applicants/' + id, {
    method: 'DELETE', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body),
  }));
}

/** A submitted application with locked documents, an edit and a Pending voucher without a receipt. */
async function pendingApplicant(pg: PGlite) {
  const [candidate] = await database.insert(users).values({
    cnic, fullName: 'Pending Example', email: 'pending@example.invalid', mobile: '03001234568', passwordHash: 'fixture-user',
  }).returning();
  const { rows: [application] } = await pg.query<{ id: string }>(
    'INSERT INTO applications (user_id, posts) VALUES ($1, ARRAY[\'driver\']) RETURNING id', [candidate.id],
  );
  await pg.query(`INSERT INTO application_documents (application_id, field_path, storage_key, content_type, original_filename, bytes, storage_legacy)
    VALUES ($1, 'personal.photo', 'r2/pending-photo', 'image/jpeg', 'photo.jpg', 200, false),
      ($1, 'personal.cnicFront', 'r2/pending-cnic', 'image/jpeg', 'cnic.jpg', 200, false)`, [application.id]);
  await pg.query("UPDATE applications SET status = 'submitted', submitted_at = now() WHERE id = $1", [application.id]);
  await pg.query(`INSERT INTO vouchers (voucher_no, application_id, user_id, amount, fee_per_post, posts, bank_snapshot, due_date)
    VALUES ('DEL-PEND', $1, $2, 1500, 1500, ARRAY['driver'], '{}', current_date)`, [application.id, candidate.id]);
  await pg.query("INSERT INTO application_edits (application_id, user_id, changed_paths, before, after) VALUES ($1, $2, ARRAY['x'], '{}', '{}')",
    [application.id, candidate.id]);
  await pg.query("INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, request_ip) VALUES ($1, repeat('e', 64), now(), 'test')", [candidate.id]);
  await pg.query("INSERT INTO pending_asset_deletions (user_id, storage_key) VALUES ($1, 'r2/pending-old')", [candidate.id]);
  await pg.query("INSERT INTO login_attempts (cnic, ip, succeeded) VALUES ($1, 'test', false)", [cnic]);
  await pg.query("INSERT INTO password_reset_attempts (cnic, ip, succeeded) VALUES ($1, 'test', false)", [cnic]);
  return candidate.id;
}

async function signInStaff() {
  const [staff] = await database.insert(admins).values({
    fullName: 'Staff', email: 'staff@example.invalid', passwordHash: 'fixture-staff',
  }).returning();
  jar.set(adminCookieName(), await signAdminToken(staff, false, loadAdminAuthEnv()));
}

function counter(pg: PGlite) {
  return async (table: string) => (await pg.query<{ count: number }>(`SELECT count(*)::int AS count FROM ${table}`)).rows[0].count;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  removeObject.mockReset();
  jar.clear();
});

it('returns 500 and changes nothing while migration 0018 is missing, then deletes once it is applied', async () => {
  vi.stubEnv('ADMIN_JWT_SECRET', 'delete-pending-staff-test-signing-key');
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const pg = new PGlite();
  database = drizzle(pg);
  const count = counter(pg);
  try {
    // The production database had migrations 0000–0017 only.
    await migrateTemporaryPostgres(pg, 0, 17);
    await signInStaff();
    const id = await pendingApplicant(pg);
    const before = await Promise.all(ownedTables.map(count));
    expect(before.every((rows) => rows > 0)).toBe(true);

    const failure = await deletion(id);
    expect(failure.status).toBe(500);
    expect(await failure.json()).toMatchObject({ error: { message: 'Could not delete the applicant. Nothing was changed.' } });
    expect(await Promise.all(ownedTables.map(count))).toEqual(before);
    expect(await count('admin_audit_log')).toBe(0);
    expect(removeObject).not.toHaveBeenCalled();
    const line = logged.mock.calls.map((call) => call.join(' ')).join('\n');
    expect(line).toContain('code=42P01');
    expect(line).toContain('pending_storage_deletions');
    for (const secret of [cnic, '82303-8146000-3', 'pending@example.invalid', '03001234568', 'Pending Example']) {
      expect(line).not.toContain(secret);
    }

    await pg.exec(await readFile('drizzle/0018_admin_delete_applicant.sql', 'utf8'));
    const success = await deletion(id);
    expect(success.status).toBe(200);
    expect(await success.json()).toEqual({ deleted: true, filesPending: 0 });
    expect(await Promise.all(ownedTables.map(count))).toEqual(ownedTables.map(() => 0));
    expect(await count('pending_storage_deletions')).toBe(0);
    expect(removeObject.mock.calls.map(([key]) => key).sort()).toEqual(['r2/pending-cnic', 'r2/pending-old', 'r2/pending-photo']);
    expect((await pg.query(`SELECT action, target_id, meta->>'reasonCode' AS code, meta->>'reason' AS reason FROM admin_audit_log`)).rows)
      .toEqual([{ action: 'applicant.delete', target_id: id, code: 'FEE_NOT_PAID', reason: 'Testing fee not paid' }]);
  } finally {
    await pg.close();
  }
}, 60_000);

it('rolls back a Pending delete that fails mid-transaction, and the locks still apply without the flag', async () => {
  vi.stubEnv('ADMIN_JWT_SECRET', 'delete-pending-staff-test-signing-key');
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const pg = new PGlite();
  database = drizzle(pg);
  const count = counter(pg);
  try {
    await migrateTemporaryPostgres(pg);
    await signInStaff();
    const id = await pendingApplicant(pg);
    const before = await Promise.all(ownedTables.map(count));

    await expect(pg.query("DELETE FROM application_documents WHERE field_path = 'personal.photo'"))
      .rejects.toMatchObject({ code: '23514' });
    await pg.exec(`CREATE FUNCTION fail_application_delete() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'fixture rollback'; END $$;
      CREATE TRIGGER fail_application_delete BEFORE DELETE ON applications FOR EACH ROW EXECUTE FUNCTION fail_application_delete();`);

    const failure = await deletion(id);
    expect(failure.status).toBe(500);
    expect(logged.mock.calls.map((call) => call.join(' ')).join('\n')).toContain('code=P0001');
    expect(await Promise.all(ownedTables.map(count))).toEqual(before);
    expect(await count('admin_audit_log')).toBe(0);
    expect(await count('pending_storage_deletions')).toBe(0);
    expect(removeObject).not.toHaveBeenCalled();
    // The transaction-local flag does not leak to later statements.
    await expect(pg.query("DELETE FROM application_documents WHERE field_path = 'personal.photo'"))
      .rejects.toMatchObject({ code: '23514' });
  } finally {
    await pg.close();
  }
}, 60_000);
