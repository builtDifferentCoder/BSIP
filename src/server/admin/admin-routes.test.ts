import { PGlite } from '@electric-sql/pglite';
import { hash } from 'bcryptjs';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { expect, it, vi } from 'vitest';
import { adminCookieName, authCookieName, publicEnv } from '@/lib/env';
import { migrateTemporaryPostgres } from '../db/temporary-postgres.test-support';
import { POST as login } from '@/app/api/admin/auth/login/route';
import { POST as logout } from '@/app/api/admin/auth/logout/route';
import { GET as adminMe } from '@/app/api/admin/auth/me/route';
import { POST as changePassword } from '@/app/api/admin/account/password/route';
import { GET as staffList, POST as createStaff } from '@/app/api/admin/admins/route';
import { GET as list } from '@/app/api/admin/applicants/route';
import { GET as detail } from '@/app/api/admin/applicants/[userId]/route';
import { GET as download } from '@/app/api/admin/vouchers/[voucherId]/pdf/route';
import { GET as uploadedReceipt } from '@/app/api/admin/vouchers/[voucherId]/receipt/route';
import { POST as reject } from '@/app/api/admin/vouchers/[voucherId]/reject/route';
import { POST as verifyRejected } from '@/app/api/admin/vouchers/[voucherId]/verify-rejected/route';
import { GET as exportUnpaid } from '@/app/api/admin/exports/unpaid-applicants.xlsx/route';
import { GET as exportStats } from '@/app/api/admin/stats/pdf/route';
import { GET as candidateVoucher } from '@/app/api/vouchers/me/route';
import { POST as verify } from '@/app/api/admin/vouchers/[voucherId]/verify/route';
import { GET as stats, POST as refreshStats } from '@/app/api/admin/stats/route';
import { GET as candidateMe } from '@/app/api/auth/me/route';
import { POST as signUp } from '@/app/api/auth/signup/route';

const jar = vi.hoisted(() => new Map<string, string>());
let database: PgliteDatabase;
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ unstable_cache: (load: unknown) => load, revalidateTag: vi.fn() }));
vi.mock('../storage/r2', () => ({ signedUrl: async () => 'https://example.invalid/test-signed-object' }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => ({ value: jar.get(name) }),
    set: (name: string, value: string) => jar.set(name, value),
  }),
}));
vi.mock('../db/client', () => ({
  get db() { return database; },
  withTransaction: (work: Parameters<PgliteDatabase['transaction']>[0]) => database.transaction(work),
}));

function request(path: string, input?: object) {
  return new Request(new URL(path, publicEnv.NEXT_PUBLIC_APP_URL), input ? {
    method: 'POST', body: JSON.stringify(input), headers: {
      'Content-Type': 'application/json', Origin: new URL(publicEnv.NEXT_PUBLIC_APP_URL).origin,
    },
  } : undefined);
}

it('separates sessions, protects every admin route and audits successful staff actions', async () => {
  vi.stubEnv('CANDIDATE_REGISTRATION_OPEN', 'true');
  vi.stubEnv('JWT_SECRET', 'isolated-candidate-tests-secret-123');
  vi.stubEnv('ADMIN_JWT_SECRET', 'isolated-staff-tests-secret-456789');
  vi.stubEnv('BCRYPT_ROUNDS', '4');
  const pg = new PGlite();
  database = drizzle(pg);
  const candidate = { cnic: '35202-1234567-1', mobile: '03001234567', email: 'candidate@example.invalid', password: 'CandidatePass123', fullName: 'Test Candidate' };
  const voucherId = '00000000-0000-4000-8000-000000000004';
  const reason = { rejectionReason: 'Uploaded receipt does not match the voucher.' };
  const rejection = { reasonCode: 'OTHER', reasonText: reason.rejectionReason };
  const voucherPath = '/api/admin/vouchers/' + voucherId;
  const adminRoutes: Array<[string, (request: Request) => Promise<Response>, object?]> = [
    ['/api/admin/auth/me', adminMe], ['/api/admin/auth/logout', logout, {}],
    ['/api/admin/admins', staffList], ['/api/admin/admins', createStaff, {}],
    ['/api/admin/account/password', changePassword, {}], ['/api/admin/applicants', list],
    ['/api/admin/applicants/' + voucherId, detail], [voucherPath + '/pdf', download],
    [voucherPath + '/receipt', uploadedReceipt], [voucherPath + '/reject', reject, {}], [voucherPath + '/verify', verify, {}],
    [voucherPath + '/verify-rejected', verifyRejected, {}], ['/api/admin/stats/pdf', exportStats],
    ['/api/admin/exports/unpaid-applicants.xlsx', exportUnpaid],
    ['/api/admin/stats', stats], ['/api/admin/stats', refreshStats, {}],
  ];
  try {
    await migrateTemporaryPostgres(pg);
    const noStaffAccess = async () => {
      for (const [path, handler, input] of adminRoutes) {
        expect((await handler(request(path, input))).status, path).toBe(401);
      }
    };
    await noStaffAccess();
    const signup = await signUp(request('/api/auth/signup', { ...candidate, confirmPassword: candidate.password }));
    expect(signup.status).toBe(201);
    const { user }: { user: { id: string } } = await signup.json();
    expect((await candidateMe(request('/api/auth/me'))).status).toBe(200);
    await noStaffAccess();
    const candidateToken = jar.get(authCookieName())!;
    const candidateDuplicate = await signUp(request('/api/auth/signup', {
      ...candidate, email: 'another@example.invalid', confirmPassword: candidate.password,
    }));
    expect(candidateDuplicate.status).toBe(409);
    await expect(candidateDuplicate.json()).resolves.toMatchObject({ error: { code: 'CNIC_IN_USE' } });
    jar.set(adminCookieName(), candidateToken);
    await noStaffAccess();
    jar.clear();

    await pg.query("INSERT INTO admins (email,full_name,password_hash,is_super) VALUES ('staff@example.invalid','Staff',$1,true)",
      [await hash('superadmin', 4)]);
    expect((await login(request('/api/admin/auth/login', { email: 'staff@example.invalid', password: 'superadmin' }))).status).toBe(200);
    expect((await candidateMe(request('/api/auth/me'))).status).toBe(401);
    const oldAdminToken = jar.get(adminCookieName())!;
    jar.set(authCookieName(), oldAdminToken);
    expect((await candidateMe(request('/api/auth/me'))).status).toBe(401);
    jar.set(authCookieName(), candidateToken);
    const profiles = await staffList(request('/api/admin/admins'));
    expect(await profiles.text()).not.toContain('passwordHash');
    const newAdmin = { email: 'new@example.invalid', fullName: 'New Staff', password: 'NewStaffPass123', confirmPassword: 'NewStaffPass123' };
    expect((await createStaff(request('/api/admin/admins', newAdmin))).status).toBe(201);
    expect((await createStaff(request('/api/admin/admins', newAdmin))).status).toBe(409);
    expect((await createStaff(request('/api/admin/admins', { ...newAdmin, email: candidate.email }))).status).toBe(409);

    for (const q of ['3520212345671', '35202-1234567-1']) {
      const result = await list(request('/api/admin/applicants?' + new URLSearchParams({ q })));
      await expect(result.json()).resolves.toMatchObject({ total: 1, rows: [{ userId: user.id }] });
    }

    const { rows: [app] } = await pg.query<{ id: string }>(
      "INSERT INTO applications (user_id,status,posts,test_centre,province) VALUES ($1,'submitted',ARRAY['driver'],'Lahore','Punjab') RETURNING id", [user.id],
    );
    await pg.query(`INSERT INTO vouchers (id,voucher_no,application_id,user_id,amount,fee_per_post,posts,bank_snapshot,due_date)
      VALUES ($1,'VCH-0001',$2,$3,1500,1500,ARRAY['driver'], $4,current_date)`, [
      voucherId, app.id, user.id,
      { bankName: 'Demo bank', accountTitle: 'Test', accountNumber: '1234', iban: 'DEMO', branch: 'Test', branchCode: '01' },
    ]);
    expect((await verify(request(voucherPath + '/verify', {}))).status).toBe(409);
    expect((await reject(request(voucherPath + '/reject', rejection))).status).toBe(409);
    expect((await verifyRejected(request(voucherPath + '/verify-rejected', {}))).status).toBe(409);
    await pg.exec(`UPDATE vouchers SET status='unverified', receipt_key='fixture/receipt',
      receipt_filename='receipt.jpg', receipt_content_type='image/jpeg', receipt_bytes=200, transaction_ref='reference-1',
      paid_amount=1500, paid_on=current_date, payment_channel='1bill', receipt_submitted_at=now()`);
    expect((await verifyRejected(request(voucherPath + '/verify-rejected', {}))).status).toBe(409);
    const queue = await list(request('/api/admin/applicants?status=unverified&view=tiles'));
    expect(queue.status).toBe(200);
    await expect(queue.json()).resolves.toMatchObject({
      counts: { unverified: 1 }, rows: [{ userId: user.id, voucherNo: 'VCH-0001', verification: null }],
    });
    await expect((await uploadedReceipt(request(voucherPath + '/receipt'))).json()).resolves.toMatchObject({
      receipt: { viewUrl: 'https://example.invalid/test-signed-object' },
    });
    const search = await list(request('/api/admin/applicants?' + new URLSearchParams({ q: "%' OR TRUE --" })));
    await expect(search.json()).resolves.toMatchObject({ total: 0, rows: [] });
    expect((await detail(request('/api/admin/applicants/' + voucherId))).status).toBe(404);
    const record = await detail(request('/api/admin/applicants/' + user.id));
    await expect(record.json()).resolves.toMatchObject({
      payment: { receipt: { viewUrl: 'https://example.invalid/test-signed-object' } },
    });
    const approvals = await Promise.all([verify(request(voucherPath + '/verify', {})), verify(request(voucherPath + '/verify', {}))]);
    expect(approvals.map((response) => response.status).sort()).toEqual([200, 409]);
    expect((await download(request(voucherPath + '/pdf'))).headers.get('content-disposition')).toContain('VCH-0001');

    expect((await verifyRejected(request(voucherPath + '/verify-rejected', {}))).status).toBe(409);
    const secondSignup = await signUp(request('/api/auth/signup', {
      ...candidate, cnic: '35202-1234567-2', email: 'rejected@example.invalid',
      fullName: 'Rejected Candidate', confirmPassword: candidate.password,
    }));
    expect(secondSignup.status).toBe(201);
    const { user: rejectedUser }: { user: { id: string } } = await secondSignup.json();
    const { rows: [second] } = await pg.query<{ id: string }>(`
      WITH new_app AS (
        INSERT INTO applications (user_id, status, posts, test_centre)
        VALUES ($1, 'submitted', ARRAY['driver'], 'Lahore') RETURNING id, user_id
      )
      INSERT INTO vouchers (voucher_no, application_id, user_id, amount, fee_per_post, posts, bank_snapshot, due_date)
      SELECT 'VCH-0002', id, user_id, 1500, 1500, ARRAY['driver'],
        (SELECT bank_snapshot FROM vouchers WHERE voucher_no = 'VCH-0001'), current_date FROM new_app RETURNING id
    `, [rejectedUser.id]);
    const secondPath = '/api/admin/vouchers/' + second.id;
    expect((await reject(request(secondPath + '/reject', rejection))).status).toBe(409);
    await pg.query(`UPDATE vouchers SET status='unverified', receipt_key='fixture/receipt-2.pdf',
      receipt_filename='receipt.pdf', receipt_content_type='application/pdf', receipt_bytes=200, transaction_ref='reference-2',
      paid_amount=1500, paid_on=current_date, payment_channel='1bill', receipt_submitted_at=now() WHERE id=$1`, [second.id]);
    await expect((await uploadedReceipt(request(secondPath + '/receipt'))).json()).resolves.toMatchObject({
      receipt: { contentType: 'application/pdf', pdfUrl: 'https://example.invalid/test-signed-object' },
    });
    expect((await reject(request(secondPath + '/reject', {}))).status).toBe(422);
    expect((await reject(request(secondPath + '/reject', reason))).status).toBe(422);
    await expect(pg.query("UPDATE vouchers SET status='rejected' WHERE id=$1", [second.id]))
      .rejects.toMatchObject({ code: '23514' });
    const rejections = await Promise.all([
      reject(request(secondPath + '/reject', { ...rejection, reasonText: '  ' + rejection.reasonText + '  ' })),
      reject(request(secondPath + '/reject', rejection)),
    ]);
    expect(rejections.map((response) => response.status).sort()).toEqual([200, 409]);
    await expect(rejections.find((response) => response.ok)!.json()).resolves.toMatchObject({
      voucher: { status: 'rejected', verifiedAt: null, verifiedBy: null, transactionRef: 'reference-2', ...reason },
    });
    expect((await verify(request(secondPath + '/verify', {}))).status).toBe(409);
    await expect(pg.query("UPDATE vouchers SET status='pending' WHERE id=$1", [second.id])).rejects.toMatchObject({ code: '23514' });
    for (const filters of ['', '&centre=Lahore']) {
      const rejectedList = await list(request('/api/admin/applicants?status=rejected' + filters));
      await expect(rejectedList.json()).resolves.toMatchObject({
        counts: { pending: 0, unverified: 0, rejected: 1 }, rows: [{ voucherStatus: 'rejected', ...reason }],
      });
    }

    await expect((await candidateVoucher(request('/api/vouchers/me'))).json()).resolves.toMatchObject({
      view: { status: 'rejected' }, ...reason,
    });
    const wrongOrigin = new Request(request(secondPath + '/verify-rejected', {}), {
      headers: { Origin: 'https://example.invalid', 'Content-Type': 'application/json' },
    });
    expect((await verifyRejected(wrongOrigin)).status).toBe(403);
    const restored = await Promise.all([
      verifyRejected(request(secondPath + '/verify-rejected', {})),
      verifyRejected(request(secondPath + '/verify-rejected', {})),
    ]);
    expect(restored.map((response) => response.status).sort()).toEqual([200, 409]);
    await expect(restored.find((response) => response.ok)!.json()).resolves.toMatchObject({
      voucher: { status: 'verified', verifiedAt: expect.any(String), verifiedBy: expect.any(String), ...reason },
    });
    await expect((await candidateVoucher(request('/api/vouchers/me'))).json()).resolves.toMatchObject({
      view: { status: 'verified' }, rejectionReason: null,
    });
    await expect((await list(request('/api/admin/applicants?status=rejected'))).json()).resolves.toMatchObject({
      counts: { rejected: 0, verified: 2 }, rows: [],
    });
    const report = await exportStats(request('/api/admin/stats/pdf?range=7d&granularity=week'));
    expect(report.status).toBe(200);
    expect(report.headers.get('cache-control')).toBe('no-store');
    expect(report.headers.get('content-disposition')).toMatch(/BASIP-stats-\d{4}-\d{2}-\d{2}-\d{4}\.pdf/);
    const pdf = Buffer.from(await report.arrayBuffer()).toString('latin1');
    expect(pdf.startsWith('%PDF')).toBe(true);
    expect(pdf).toContain('/Title (Technical post statistics)');
    expect(pdf).toContain('/Title (Non-technical post statistics)');
    await expect(pg.query("SELECT meta FROM admin_audit_log WHERE action = 'voucher.reject'")).resolves.toMatchObject({
      rows: [{ meta: { voucherNo: 'VCH-0002', reasonCode: 'OTHER', ...reason } }],
    });
    await expect(pg.query("SELECT meta FROM admin_audit_log WHERE action = 'stats.export'")).resolves.toMatchObject({
      rows: [{ meta: { range: '7d', granularity: 'week' } }],
    });

    expect((await changePassword(request('/api/admin/account/password', {
      currentPassword: 'incorrect', newPassword: 'UpdatedAdmin456', confirm: 'UpdatedAdmin456',
    }))).status).toBe(422);
    expect((await changePassword(request('/api/admin/account/password', {
      currentPassword: 'superadmin', newPassword: 'UpdatedAdmin456', confirm: 'UpdatedAdmin456',
    }))).status).toBe(204);
    const updatedToken = jar.get(adminCookieName())!;
    jar.set(adminCookieName(), oldAdminToken);
    expect((await adminMe(request('/api/admin/auth/me'))).status).toBe(401);
    jar.set(adminCookieName(), updatedToken);
    await expect((await adminMe(request('/api/admin/auth/me'))).json()).resolves.toMatchObject({ admin: { mustChange: false } });
    expect((await logout(request('/api/admin/auth/logout', {}))).status).toBe(204);
    expect((await candidateMe(request('/api/auth/me'))).status).toBe(200);
    expect((await pg.query<{ action: string }>('SELECT action FROM admin_audit_log ORDER BY action')).rows.map(({ action }) => action))
      .toEqual(['admin.create', 'admin.password_change', 'applicant.view', 'login', 'stats.export', 'voucher.reject', 'voucher.verify', 'voucher.verify_rejected']);
  } finally {
    await pg.close();
    jar.clear();
    vi.unstubAllEnvs();
  }
}, 90_000);
