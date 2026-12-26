import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import ExcelJS from 'exceljs';
import { expect, it, vi } from 'vitest';
import { GET } from '@/app/api/admin/exports/unpaid-applicants.xlsx/route';
import { formatMobile } from '@/features/application/schema/common';
import { adminCookieName, authCookieName, loadAdminAuthEnv, publicEnv } from '@/lib/env';
import { signAdminToken } from '../admin-auth/jwt';
import { signSessionToken } from '../auth/jwt';
import { admins, users } from '../db/schema';
import { migrateTemporaryPostgres } from '../db/temporary-postgres.test-support';
import { exportFilename } from './export-filename';

const jar = vi.hoisted(() => new Map<string, string>());
let database: PgliteDatabase;
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => ({ value: jar.get(name) }) }) }));
vi.mock('../db/client', () => ({ get db() { return database; } }));

const download = () => GET(new Request(new URL('/api/admin/exports/unpaid-applicants.xlsx', publicEnv.NEXT_PUBLIC_APP_URL)));

it('formats mobile numbers and names the file with Asia/Karachi time', () => {
  expect(formatMobile('03001234567')).toBe('0300-1234567');
  expect(formatMobile('0300 1234567')).toBe('0300-1234567');
  expect(formatMobile('12345')).toBe('12345');
  expect(formatMobile(null)).toBe('');
  expect(exportFilename('unpaid-applicants', 'xlsx', new Date('2026-12-23T19:05:00Z'))).toBe('BASIP-unpaid-applicants-2026-12-24-0005.xlsx');
});

it('exports only submitted applicants with a pending voucher to staff', async () => {
  vi.stubEnv('JWT_SECRET', 'unpaid-export-candidate-test-signing-key');
  vi.stubEnv('ADMIN_JWT_SECRET', 'unpaid-export-staff-test-signing-key');
  const pg = new PGlite();
  database = drizzle(pg);
  try {
    await migrateTemporaryPostgres(pg);
    const [staff] = await database.insert(admins).values({ fullName: 'Staff', email: 'staff@example.invalid', passwordHash: 'fixture' }).returning();

    async function applicant(n: number, status: 'draft' | 'pending' | 'unverified' | 'verified' | 'rejected', submittedAt: string, mobile?: string) {
      const [user] = await database.insert(users).values({
        cnic: '352021234567' + n, fullName: 'Applicant ' + n, email: n + '@example.invalid', mobile: '0311000000' + n, passwordHash: 'fixture',
      }).returning();
      await pg.query(`INSERT INTO applications (user_id, status, posts, submitted_at, data)
        VALUES ($1, $2, ARRAY['driver','udc'], $3, $4)`,
      [user.id, status === 'draft' ? 'draft' : 'submitted', status === 'draft' ? null : submittedAt, { personal: { mobile } }]);
      if (status === 'draft') return user;
      await pg.query(`INSERT INTO vouchers (voucher_no, application_id, user_id, amount, fee_per_post, posts, bank_snapshot, due_date)
        SELECT $2, id, user_id, 3000, 1500, posts, '{}', '2026-12-31' FROM applications WHERE user_id = $1`, [user.id, 'VCH-' + n]);
      if (status === 'pending') return user;
      await pg.query(`UPDATE vouchers SET status = 'unverified', receipt_key = voucher_no, receipt_content_type = 'image/jpeg',
        receipt_filename = 'receipt.jpg', receipt_bytes = 400, transaction_ref = voucher_no, paid_amount = 3000,
        paid_on = current_date, payment_channel = '1bill', receipt_submitted_at = now() WHERE user_id = $1`, [user.id]);
      if (status === 'verified') await pg.query("UPDATE vouchers SET status = 'verified', verified_at = now(), verified_by = $2 WHERE user_id = $1", [user.id, staff.id]);
      if (status === 'rejected') await pg.query("UPDATE vouchers SET status = 'rejected', rejection_reason = 'Fake slip' WHERE user_id = $1", [user.id]);
      return user;
    }
    const candidate = await applicant(1, 'pending', '2026-12-10T20:30:00Z', '03001234567');
    await applicant(2, 'pending', '2026-12-08T05:00:00Z', '');
    await applicant(3, 'unverified', '2026-12-07T05:00:00Z');
    await applicant(4, 'verified', '2026-12-07T05:00:00Z');
    await applicant(5, 'rejected', '2026-12-07T05:00:00Z');
    await applicant(6, 'draft', '');

    expect((await download()).status).toBe(401);
    const candidateToken = await signSessionToken({ ...candidate, role: 'user' });
    jar.set(authCookieName(), candidateToken);
    expect((await download()).status).toBe(401);
    jar.set(adminCookieName(), candidateToken);
    expect((await download()).status).toBe(401);
    expect((await pg.query('SELECT 1 FROM admin_audit_log')).rows).toEqual([]);

    jar.set(adminCookieName(), await signAdminToken(staff, false, loadAdminAuthEnv()));
    const response = await download();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(response.headers.get('content-disposition')).toMatch(/filename="BASIP-unpaid-applicants-\d{4}-\d{2}-\d{2}-\d{4}\.xlsx"/);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    const sheet = workbook.worksheets[0];
    const cells = (row: number) => (sheet.getRow(row).values as ExcelJS.CellValue[]).slice(1);
    expect(sheet.rowCount).toBe(3);
    expect(cells(1)).toEqual(['S.No', 'Name', 'Mobile Number', 'CNIC', 'Voucher No', 'Amount (Rs)', 'Posts', 'Submitted On (PKT)']);
    expect(cells(2)).toEqual([1, 'Applicant 2', '0311-0000002', '35202-1234567-2', 'VCH-2', 3000,
      'Staff Car Driver (BPS-4); UDC (BPS-13)', new Date('2026-12-08T10:00:00Z')]);
    // 20:30 UTC on the 10th is 01:30 on the 11th in Pakistan.
    expect(cells(3)).toEqual([2, 'Applicant 1', '0300-1234567', '35202-1234567-1', 'VCH-1', 3000, expect.any(String), new Date('2026-12-11T01:30:00Z')]);
    for (const column of [3, 4]) {
      expect(sheet.getCell(3, column).type).toBe(ExcelJS.ValueType.String);
      expect(sheet.getCell(3, column).numFmt).toBe('@');
    }
    expect(sheet.getCell('A1').font.bold).toBe(true);
    expect(sheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(sheet.autoFilter).toBe('A1:H3');
    expect((await pg.query('SELECT action, target_type, meta FROM admin_audit_log')).rows)
      .toEqual([{ action: 'export.unpaid', target_type: 'export', meta: { rowCount: 2 } }]);
  } finally {
    await pg.close();
    jar.clear();
    vi.unstubAllEnvs();
  }
}, 90_000);
