import { SignJWT } from 'jose';
import { expect, it, vi } from 'vitest';
import { adminCreateSchema, adminNext, adminPasswordSchema } from '@/features/admin/auth';
import { passwordRevision, signAdminToken, verifyAdminToken } from './jwt';

vi.mock('server-only', () => ({}));

const settings = {
  ADMIN_JWT_SECRET: 'test-staff-key-separate-from-candidate',
  ADMIN_JWT_EXPIRES_IN: 60,
  BCRYPT_ROUNDS: 4,
  LOGIN_MAX_ATTEMPTS: 5,
  LOGIN_WINDOW_MINUTES: 15,
};
const admin = { id: 'ba573f95-3253-45ad-a8d0-6aefe0e1098f', email: 'staff@example.invalid', passwordHash: 'test-hash' };

it('requires the admin audience and admin kind in a signed token', async () => {
  const token = await signAdminToken(admin, true, settings);
  await expect(verifyAdminToken(token, settings)).resolves.toMatchObject({
    sub: admin.id, email: admin.email, kind: 'admin', must_change: true,
    revision: passwordRevision(admin.passwordHash, settings.ADMIN_JWT_SECRET),
  });
  const candidate = await new SignJWT({ role: 'user', email: admin.email })
    .setSubject(admin.id).setAudience('basip-admin').setIssuer('basip-admin')
    .setIssuedAt().setExpirationTime('1m').setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .sign(new TextEncoder().encode(settings.ADMIN_JWT_SECRET));
  await expect(verifyAdminToken(candidate, settings)).resolves.toBeNull();
  await expect(verifyAdminToken(token, { ...settings, ADMIN_JWT_SECRET: 'another-test-signing-key' })).resolves.toBeNull();
});

it('validates admin credentials and permits only admin redirect targets', () => {
  expect(adminNext('/admin/applicants?status=verified')).toBe('/admin/applicants?status=verified');
  for (const path of ['/admin/login', '/login', '//example.invalid/admin', '/admin/%2e%2e/apply']) {
    expect(adminNext(path)).toBeNull();
  }
  const input = { fullName: 'Staff Member', email: ' STAFF@example.invalid ', password: 'TestPassword12' };
  expect(adminCreateSchema.parse({ ...input, confirmPassword: input.password }).email).toBe('staff@example.invalid');
  expect(adminCreateSchema.safeParse({ ...input, password: '1234567890', confirmPassword: '1234567890' }).success).toBe(false);
  expect(adminPasswordSchema.safeParse({ currentPassword: 'superadmin', newPassword: input.password, confirm: 'other' }).success).toBe(false);
});
