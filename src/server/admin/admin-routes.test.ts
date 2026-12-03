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
import { GET as preview } from '@/app/api/admin/vouchers/[voucherId]/receipt-preview/route';
import { POST as verify } from '@/app/api/admin/vouchers/[voucherId]/verify/route';
import { GET as stats, POST as refreshStats } from '@/app/api/admin/stats/route';
import { GET as candidateMe } from '@/app/api/auth/me/route';
import { POST as signUp } from '@/app/api/auth/signup/route';

const jar = vi.hoisted(() => new Map<string, string>());
let database: PgliteDatabase;
vi.mock('server-only', () => ({}));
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
  vi.stubEnv('JWT_SECRET', 'isolated-candidate-tests-secret-123');
  vi.stubEnv('ADMIN_JWT_SECRET', 'isolated-staff-tests-secret-456789');
  vi.stubEnv('BCRYPT_ROUNDS', '4');
  vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'basip-test-fixture');
  vi.stubEnv('CLOUDINARY_API_KEY', 'local-test-key');
  vi.stubEnv('CLOUDINARY_API_SECRET', 'local-test-secret');
  const pg = new PGlite();
  database = drizzle(pg);
  const candidate = { email: 'candidate@example.invalid', password: 'CandidatePass123', fullName: 'Test Candidate' };
  const voucherId = '00000000-0000-4000-8000-000000000004';
  const voucherPath = '/api/admin/vouchers/' + voucherId;
  const adminRoutes: Array<[string, (request: Request) => Promise<Response>, object?]> = [
    ['/api/admin/auth/me', adminMe], ['/api/admin/auth/logout', logout, {}],
    ['/api/admin/admins', staffList], ['/api/admin/admins', createStaff, {}],
    ['/api/admin/account/password', changePassword, {}], ['/api/admin/applicants', list],
    ['/api/admin/applicants/' + voucherId, detail], [voucherPath + '/pdf', download],
    [voucherPath + '/receipt-preview', preview], [voucherPath + '/verify', verify, {}],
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

    const { rows: [app] } = await pg.query<{ id: string }>(
      "INSERT INTO applications (user_id,status,posts,test_centre,province) VALUES ($1,'submitted',ARRAY['driver'],'Lahore','Punjab') RETURNING id", [user.id],
    );
    await pg.query(`INSERT INTO vouchers (id,voucher_no,application_id,user_id,amount,fee_per_post,posts,bank_snapshot,due_date)
      VALUES ($1,'VCH-0001',$2,$3,1500,1500,ARRAY['driver'], $4,current_date)`, [
      voucherId, app.id, user.id,
      { bankName: 'Demo bank', accountTitle: 'Test', accountNumber: '1234', iban: 'DEMO', branch: 'Test', branchCode: '01' },
    ]);
    expect((await verify(request(voucherPath + '/verify', {}))).status).toBe(409);
    await pg.exec(`UPDATE vouchers SET status='unverified', receipt_public_id='fixture/receipt',
      receipt_url='https://example.invalid/image/authenticated/receipt.jpg', receipt_format='jpg', transaction_ref='reference-1',
      paid_amount=1500, paid_on=current_date, payment_channel='1bill', receipt_submitted_at=now()`);
    const tileResponse = await list(request('/api/admin/applicants?status=unverified&view=tiles'));
    expect(tileResponse.status).toBe(200);
    await expect(tileResponse.json()).resolves.toMatchObject({
      counts: { unverified: 1 }, rows: [{ userId: user.id, verification: { view: { voucherNo: 'VCH-0001' } } }],
    });
    const search = await list(request('/api/admin/applicants?' + new URLSearchParams({ q: "%' OR TRUE --" })));
    await expect(search.json()).resolves.toMatchObject({ total: 0, rows: [] });
    expect((await detail(request('/api/admin/applicants/' + voucherId))).status).toBe(404);
    const record = await detail(request('/api/admin/applicants/' + user.id));
    await expect(record.json()).resolves.toMatchObject({
      payment: { receipt: { viewUrl: expect.stringContaining('expires_at=') } },
    });
    const approvals = await Promise.all([verify(request(voucherPath + '/verify', {})), verify(request(voucherPath + '/verify', {}))]);
    expect(approvals.map((response) => response.status).sort()).toEqual([200, 409]);
    expect((await download(request(voucherPath + '/pdf'))).headers.get('content-disposition')).toContain('VCH-0001');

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
      .toEqual(['admin.create', 'admin.password_change', 'applicant.view', 'login', 'voucher.verify']);
  } finally {
    await pg.close();
    jar.clear();
    vi.unstubAllEnvs();
  }
}, 90_000);
