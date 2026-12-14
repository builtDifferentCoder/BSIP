import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { expect, it, vi } from 'vitest';
import { DELETE as remove } from '@/app/api/admin/applicants/[userId]/route';
import { POST as retry } from '@/app/api/admin/maintenance/storage-deletions/retry/route';
import { GET as candidateMe } from '@/app/api/auth/me/route';
import { adminCookieName, authCookieName, loadAdminAuthEnv, publicEnv } from '@/lib/env';
import { signAdminToken } from '../admin-auth/jwt';
import { signSessionToken } from '../auth/jwt';
import { admins, users } from '../db/schema';
import { migrateTemporaryPostgres } from '../db/temporary-postgres.test-support';
import type { Database } from '../db/connection';
import { pendingStorageJobs, processStorageDeletions } from '../storage/pending-deletions';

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
const body = { reasonCode: 'OTHER', reasonText: '  Candidate requested removal.  ', confirmCnic: '82303-8146000-1' };

function deletion(id: string, payload: object = body, requestOrigin = origin) {
  return remove(new Request(origin + '/api/admin/applicants/' + id, {
    method: 'DELETE', headers: { 'Content-Type': 'application/json', Origin: requestOrigin }, body: JSON.stringify(payload),
  }));
}
function retryRequest(requestOrigin = origin) {
  return retry(new Request(origin + '/api/admin/maintenance/storage-deletions/retry', {
    method: 'POST', headers: { Origin: requestOrigin },
  }));
}

it('authorizes deletion, rolls back on failure, serializes competing requests and retries storage', async () => {
  vi.stubEnv('JWT_SECRET', 'delete-applicant-candidate-test-signing-key');
  vi.stubEnv('ADMIN_JWT_SECRET', 'delete-applicant-staff-test-signing-key');
  const pg = new PGlite();
  database = drizzle(pg);
  try {
    await migrateTemporaryPostgres(pg);
    const [staff, superAdmin] = await database.insert(admins).values([
      { fullName: 'Staff', email: 'staff@example.invalid', passwordHash: 'fixture-staff' },
      { fullName: 'Supervisor', email: 'super@example.invalid', passwordHash: 'fixture-super', isSuper: true },
    ]).returning();
    const [candidate] = await database.insert(users).values({
      cnic: '8230381460001', fullName: 'Applicant Example', email: 'candidate@example.invalid',
      mobile: '03001234567', passwordHash: 'fixture-user',
    }).returning();
    const id = candidate.id;
    const { rows: [application] } = await pg.query<{ id: string }>(
      'INSERT INTO applications (user_id, posts) VALUES ($1, ARRAY[\'driver\']) RETURNING id', [id],
    );
    await pg.query(`INSERT INTO application_documents (application_id, field_path, storage_key, content_type, original_filename, bytes, storage_legacy)
      VALUES ($1, 'personal.photo', 'r2/photo', 'image/jpeg', 'photo.jpg', 200, false),
        ($1, 'documents.bundle', 'legacy/documents', 'application/pdf', 'documents.pdf', 300, true)`, [application.id]);
    await pg.query("UPDATE applications SET status = 'submitted', submitted_at = now() WHERE id = $1", [application.id]);
    await pg.query(`INSERT INTO vouchers (voucher_no, application_id, user_id, amount, fee_per_post, posts, bank_snapshot, due_date)
      VALUES ('DEL-0001', $1, $2, 1500, 1500, ARRAY['driver'], '{}', current_date)`, [application.id, id]);
    await pg.query(`UPDATE vouchers SET status = 'unverified', receipt_key = 'r2/receipt', receipt_content_type = 'application/pdf',
        receipt_filename = 'receipt.pdf', receipt_bytes = 400, transaction_ref = 'test-del-001', paid_amount = 1500,
        paid_on = current_date, payment_channel = 'Bank', receipt_submitted_at = now() WHERE user_id = $1`, [id]);
    await pg.query("UPDATE vouchers SET status = 'verified', verified_at = now(), verified_by = $1 WHERE user_id = $2", [superAdmin.id, id]);
    await pg.query("INSERT INTO application_edits (application_id, user_id, changed_paths, before, after) VALUES ($1, $2, ARRAY['x'], '{}', '{}')", [application.id, id]);
    await pg.query("INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, request_ip) VALUES ($1, repeat('f', 64), now(), 'test')", [id]);
    await pg.query("INSERT INTO pending_asset_deletions (user_id, storage_key) VALUES ($1, 'r2/old-draft')", [id]);
    await pg.query("INSERT INTO login_attempts (cnic, ip, succeeded) VALUES ($1, 'test', false)", [candidate.cnic]);
    await pg.query("INSERT INTO password_reset_attempts (cnic, ip, succeeded) VALUES ($1, 'test', false)", [candidate.cnic]);

    const me = () => candidateMe(new Request(origin + '/api/auth/me'));
    expect((await deletion(id)).status).toBe(401);
    expect((await retryRequest()).status).toBe(401);
    jar.set(authCookieName(), await signSessionToken({ ...candidate, role: 'user' }));
    expect((await me()).status).toBe(200);
    expect((await deletion(id)).status).toBe(401);
    jar.set(adminCookieName(), await signAdminToken(staff, false, loadAdminAuthEnv()));
    expect((await deletion(id, body, 'https://example.invalid')).status).toBe(403);
    expect((await retryRequest('https://example.invalid')).status).toBe(403);
    const nonSuper = await deletion(id);
    expect(nonSuper.status).toBe(403);
    expect(await nonSuper.json()).toMatchObject({
      error: { message: 'Only a super admin can delete an applicant who has uploaded a payment receipt.' },
    });
    jar.set(adminCookieName(), await signAdminToken(superAdmin, false, loadAdminAuthEnv()));
    const wrong = await deletion(id, { ...body, confirmCnic: '92303-8146000-1' });
    expect(wrong.status).toBe(422);
    expect(await wrong.json()).toMatchObject({ error: { message: 'The CNIC you typed does not match this applicant.' } });
    expect((await deletion(id, { ...body, reasonText: ' short ' })).status).toBe(422);
    expect((await deletion(id, { reasonCode: 'OTHER', confirmCnic: body.confirmCnic })).status).toBe(422);
    expect((await deletion(id, { ...body, reasonCode: 'FAKE_SLIP' })).status).toBe(422);
    expect((await deletion(id, { ...body, reasonCode: 'DUPLICATE' })).status).toBe(422);
    expect((await deletion(id, { reason: 'Candidate requested removal.', confirmCnic: body.confirmCnic })).status).toBe(422);

    const count = async (table: string) => (await pg.query<{ count: number }>(`SELECT count(*)::int AS count FROM ${table}`)).rows[0].count;
    const ownedTables = ['users', 'applications', 'vouchers', 'application_documents', 'application_edits',
      'password_reset_tokens', 'pending_asset_deletions', 'login_attempts', 'password_reset_attempts'];
    const before = await Promise.all(ownedTables.map(count));
    expect(before.every((rows) => rows > 0)).toBe(true);
    await expect(pg.query("DELETE FROM application_documents WHERE field_path = 'personal.photo'"))
      .rejects.toMatchObject({ code: '23514' });
    await pg.exec(`CREATE FUNCTION fail_user_delete() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'fixture rollback'; END $$;
      CREATE TRIGGER fail_user_delete BEFORE DELETE ON users FOR EACH ROW EXECUTE FUNCTION fail_user_delete();`);
    const failure = await deletion(id);
    expect(failure.status).toBe(500);
    expect(await failure.json()).toMatchObject({ error: { message: 'Could not delete the applicant. Nothing was changed.' } });
    expect(await Promise.all(ownedTables.map(count))).toEqual(before);
    expect(await count('admin_audit_log')).toBe(0);
    expect(await count('pending_storage_deletions')).toBe(0);
    expect(removeObject).not.toHaveBeenCalled();
    await expect(pg.query("DELETE FROM application_documents WHERE field_path = 'personal.photo'"))
      .rejects.toMatchObject({ code: '23514' });
    await pg.exec('DROP TRIGGER fail_user_delete ON users');

    removeObject.mockImplementation(async (key) => {
      if (key === 'r2/receipt') throw new Error('Private provider diagnostic');
    });
    const responses = await Promise.all([deletion(id), deletion(id)]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 404]);
    expect(await responses.find(({ ok }) => ok)!.json()).toEqual({ deleted: true, filesPending: 2 });
    expect(removeObject.mock.calls.map(([key]) => key).sort()).toEqual(['r2/old-draft', 'r2/photo', 'r2/receipt']);
    expect(await Promise.all(ownedTables.map(count))).toEqual(ownedTables.map(() => 0));
    expect((await me()).status).toBe(401);
    expect((await pg.query("SELECT action, target_id, meta FROM admin_audit_log")).rows).toEqual([{
      action: 'applicant.delete', target_id: id, meta: {
        reasonCode: 'OTHER', reason: 'Other: Candidate requested removal.', name: 'Applicant Example', cnicLast4: '0001', voucherNo: 'DEL-0001',
        voucherStatus: 'verified', amount: 1500, posts: ['driver'], submittedAt: expect.any(String),
      },
    }]);
    expect((await pg.query(`SELECT storage_key, provider, attempts, last_error FROM pending_storage_deletions ORDER BY storage_key`)).rows).toEqual([
      { storage_key: 'legacy/documents', provider: 'cloudinary', attempts: 1, last_error: 'Legacy storage requires the offline retry script.' },
      { storage_key: 'r2/receipt', provider: 'r2', attempts: 1, last_error: 'Storage provider could not remove the object.' },
    ]);

    removeObject.mockResolvedValue(undefined);
    const retried = await retryRequest();
    expect(retried.status).toBe(200);
    expect(await retried.json()).toMatchObject({ processed: 2, deleted: 1, filesPending: 1 });
    const legacyDelete = vi.fn<(key: string) => Promise<void>>().mockResolvedValue(undefined);
    const db = database as unknown as Database;
    expect(await processStorageDeletions(db, await pendingStorageJobs(db), legacyDelete)).toMatchObject({ deleted: 1, filesPending: 0 });
    expect(legacyDelete).toHaveBeenCalledWith('legacy/documents');
    expect(await count('pending_storage_deletions')).toBe(0);

    jar.set(adminCookieName(), await signAdminToken(staff, false, loadAdminAuthEnv()));
    const [draft, pending] = await database.insert(users).values([
      { cnic: '8230381460001', fullName: 'Draft', email: 'draft@example.invalid', passwordHash: 'fixture' },
      { cnic: '8230381460002', fullName: 'Pending', email: 'pending@example.invalid', passwordHash: 'fixture' },
    ]).returning();
    await pg.query(`WITH app AS (INSERT INTO applications (user_id, status) VALUES ($1, 'submitted') RETURNING id)
      INSERT INTO vouchers (voucher_no, application_id, user_id, amount, fee_per_post, posts, bank_snapshot, due_date)
      SELECT 'DEL-0002', id, $1, 1500, 1500, ARRAY['driver'], '{}', current_date FROM app`, [pending.id]);
    expect((await deletion(draft.id)).status).toBe(200);
    expect((await deletion(pending.id, { ...body, confirmCnic: '82303-8146000-2' })).status).toBe(200);
    expect(await count('users')).toBe(0);
  } finally {
    vi.unstubAllEnvs();
    jar.clear();
    await pg.close();
  }
}, 60_000);
