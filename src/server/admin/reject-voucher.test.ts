import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { POST as reject } from '@/app/api/admin/vouchers/[voucherId]/reject/route';
import Dashboard from '@/app/dashboard/page';
import VoucherPage from '@/app/voucher/page';
import { adminCookieName, authCookieName, loadAdminAuthEnv, publicEnv } from '@/lib/env';
import { signAdminToken } from '../admin-auth/jwt';
import { signSessionToken } from '../auth/jwt';
import { admins, users } from '../db/schema';
import { migrateTemporaryPostgres } from '../db/temporary-postgres.test-support';

const jar = vi.hoisted(() => new Map<string, string>());
let database: PgliteDatabase;
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => ({ value: jar.get(name) }) }) }));
vi.mock('../db/client', () => ({ get db() { return database; } }));
vi.mock('../storage/r2', () => ({ signedUrl: async () => 'https://example.invalid/test-signed-object' }));

const origin = new URL(publicEnv.NEXT_PUBLIC_APP_URL).origin;
const customText = 'The slip belongs to another candidate.';

function rejection(id: string, payload: object) {
  return reject(new Request(origin + '/api/admin/vouchers/' + id + '/reject', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(payload),
  }));
}

it('stores each rejection reason, audits its code and shows the text to the candidate', async () => {
  vi.stubEnv('JWT_SECRET', 'reject-voucher-candidate-test-signing-key');
  vi.stubEnv('ADMIN_JWT_SECRET', 'reject-voucher-staff-test-signing-key');
  const pg = new PGlite();
  database = drizzle(pg);
  try {
    await migrateTemporaryPostgres(pg);
    const [staff] = await database.insert(admins).values({ fullName: 'Staff', email: 'staff@example.invalid', passwordHash: 'fixture' }).returning();
    jar.set(adminCookieName(), await signAdminToken(staff, false, loadAdminAuthEnv()));

    async function unverifiedVoucher(n: number) {
      const [candidate] = await database.insert(users).values({
        cnic: '823038146000' + n, fullName: 'Candidate ' + n, email: n + '@example.invalid', passwordHash: 'fixture',
      }).returning();
      const { rows: [voucher] } = await pg.query<{ id: string }>(`
        WITH app AS (INSERT INTO applications (user_id, status, posts, submitted_at) VALUES ($1, 'submitted', ARRAY['driver'], now()) RETURNING id)
        INSERT INTO vouchers (voucher_no, application_id, user_id, amount, fee_per_post, posts, bank_snapshot, due_date)
        SELECT $2, id, $1, 1500, 1500, ARRAY['driver'], $3, current_date FROM app RETURNING id`, [candidate.id, 'REJ-' + n,
        { bankName: 'Demo bank', accountTitle: 'Test', accountNumber: '1234', iban: 'DEMO', branch: 'Test', branchCode: '01' }]);
      await pg.query(`UPDATE vouchers SET status = 'unverified', receipt_key = 'fixture/receipt', receipt_content_type = 'image/jpeg',
        receipt_filename = 'receipt.jpg', receipt_bytes = 400, transaction_ref = voucher_no, paid_amount = 1500,
        paid_on = current_date, payment_channel = '1bill', receipt_submitted_at = now() WHERE id = $1`, [voucher.id]);
      return { candidate, id: voucher.id };
    }

    const first = await unverifiedVoucher(1);
    for (const payload of [
      {}, { reasonCode: 'OTHER' }, { reasonCode: 'OTHER', reasonText: '  too short  ' }, { reasonCode: 'OTHER', reasonText: 'x'.repeat(501) },
      { reasonCode: 'FEE_NOT_PAID', reasonText: customText }, { reasonCode: 'FAKE_SLIP', reasonText: '' },
      { reasonCode: 'DUPLICATE' }, { rejectionReason: customText }, { reasonCode: 'FAKE_SLIP', confirmCnic: '82303-8146000-1' },
    ]) expect((await rejection(first.id, payload)).status, JSON.stringify(payload)).toBe(422);
    expect((await pg.query('SELECT status, rejection_reason FROM vouchers')).rows).toEqual([{ status: 'unverified', rejection_reason: null }]);
    expect((await pg.query('SELECT 1 FROM admin_audit_log')).rows).toEqual([]);

    const options = [
      [{ reasonCode: 'FEE_NOT_PAID' }, 'Testing fee not paid'],
      [{ reasonCode: 'FEE_NOT_VERIFIED' }, 'Testing fee not verified from bank'],
      [{ reasonCode: 'FAKE_SLIP' }, 'Fake banking slip'],
      [{ reasonCode: 'OTHER', reasonText: '  ' + customText + '  ' }, customText],
    ] as const;
    for (const [index, [payload, text]] of options.entries()) {
      const { candidate, id } = index ? await unverifiedVoucher(index + 1) : first;
      expect((await rejection(id, payload)).status).toBe(200);
      expect((await pg.query('SELECT status, rejection_reason FROM vouchers WHERE id = $1', [id])).rows)
        .toEqual([{ status: 'rejected', rejection_reason: text }]);
      expect((await pg.query('SELECT action, meta FROM admin_audit_log WHERE target_id = $1', [id])).rows).toEqual([{
        action: 'voucher.reject', meta: { voucherNo: 'REJ-' + (index + 1), reasonCode: payload.reasonCode, rejectionReason: text },
      }]);
      jar.set(authCookieName(), await signSessionToken({ ...candidate, role: 'user' }));
      for (const page of [Dashboard, VoucherPage]) {
        expect(renderToStaticMarkup(await page())).toContain('<div>Reason: ' + text + '</div>');
      }
    }
  } finally {
    vi.unstubAllEnvs();
    jar.clear();
    await pg.close();
  }
}, 90_000);
