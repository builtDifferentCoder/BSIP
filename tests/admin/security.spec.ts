import { candidateCnic } from '../candidate-cnic';
import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { adminCookieName, authCookieName, loadAdminSeedEnv } from '../../src/lib/env';

const missing = 'b2ae6a22-e4f2-4c92-9f4a-a273e85ea4ee';
const routes = [
  ['GET', '/api/admin/auth/me'], ['POST', '/api/admin/auth/logout'],
  ['GET', '/api/admin/admins'], ['POST', '/api/admin/admins'], ['POST', '/api/admin/account/password'],
  ['GET', '/api/admin/applicants'], ['GET', '/api/admin/applicants/' + missing],
  ['POST', '/api/admin/vouchers/' + missing + '/verify'], ['GET', '/api/admin/vouchers/' + missing + '/pdf'],
  ['GET', '/api/admin/vouchers/' + missing + '/receipt'], ['POST', '/api/admin/vouchers/' + missing + '/reject'],
  ['GET', '/api/admin/vouchers/' + missing + '/receipt-preview'], ['GET', '/api/admin/stats'], ['POST', '/api/admin/stats'],
] as const;

async function loginAdmin(request: APIRequestContext, origin: string) {
  const { ADMIN_SEED_EMAIL, ADMIN_SEED_PASSWORD } = loadAdminSeedEnv();
  const res = await request.post('/api/admin/auth/login', {
    headers: { origin }, data: { email: ADMIN_SEED_EMAIL, password: ADMIN_SEED_PASSWORD },
  });
  expect(res.status()).toBe(200);
}

test('every protected admin route rejects anonymous traffic and candidate cookies', async ({ playwright, baseURL }) => {
  const origin = String(baseURL);
  const anonymous = await playwright.request.newContext({ baseURL });
  const candidate = await playwright.request.newContext({ baseURL });
  const copied = await playwright.request.newContext({ baseURL });
  try {
    const email = 'admin-boundary-' + randomUUID() + '@example.invalid';
    const password = 'CandidatePassword123';
    expect((await candidate.post('/api/auth/signup', {
      headers: { origin }, data: { fullName: 'Candidate Boundary', cnic: candidateCnic(email), mobile: '03001234567', email, password, confirmPassword: password },
    })).status()).toBe(201);
    const token = (await candidate.storageState()).cookies.find((cookie) => cookie.name === authCookieName());
    expect(token).toBeDefined();
    for (const [method, route] of routes) {
      for (const client of [anonymous, candidate]) {
        expect((await client.fetch(route, { method, headers: { origin } })).status(), method + ' ' + route).toBe(401);
      }
      expect((await copied.fetch(route, {
        method, headers: { origin, cookie: adminCookieName() + '=' + token!.value },
      })).status(), method + ' ' + route + ' with a candidate token in the admin cookie').toBe(401);
    }
  } finally {
    await Promise.all([anonymous.dispose(), candidate.dispose(), copied.dispose()]);
  }
});

test('admin login, listing, staff creation, password error and independent logout', async ({ playwright, baseURL }) => {
  const origin = String(baseURL);
  const staff = await playwright.request.newContext({ baseURL });
  const candidate = await playwright.request.newContext({ baseURL });
  try {
    await loginAdmin(staff, origin);
    expect((await staff.get('/api/admin/auth/me')).status()).toBe(200);
    expect((await staff.get('/api/auth/me')).status()).toBe(401);

    const token = (await staff.storageState()).cookies.find((cookie) => cookie.name === adminCookieName());
    expect(token).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/' });
    expect((await candidate.get('/api/auth/me', { headers: { cookie: authCookieName() + '=' + token!.value } })).status()).toBe(401);

    const send = (path: string, data: object) => staff.post(path, { headers: { origin }, data });
    const admin = {
      email: 'new-admin-' + randomUUID() + '@example.invalid', fullName: 'New Test Admin',
      password: 'TestPassword123', confirmPassword: 'TestPassword123',
    };
    expect((await send('/api/admin/admins', { ...admin, password: 'bad', confirmPassword: 'bad' })).status()).toBe(422);
    expect((await send('/api/admin/admins', admin)).status()).toBe(201);
    expect((await send('/api/admin/admins', admin)).status()).toBe(409);
    const list = await staff.get('/api/admin/admins');
    expect(list.status()).toBe(200);
    const body: { admins: Array<Record<string, unknown>> } = await list.json();
    const added = body.admins.find((row) => row.email === admin.email);
    expect(added).toMatchObject({ email: admin.email, fullName: admin.fullName });
    expect(Object.keys(added ?? {})).toEqual(['id', 'fullName', 'email', 'isSuper', 'createdBy', 'createdAt', 'lastLoginAt']);

    const email = 'existing-candidate-' + randomUUID() + '@example.invalid';
    expect((await candidate.post('/api/auth/signup', {
      headers: { origin }, data: { ...admin, email, cnic: candidateCnic(email), mobile: '03001234567' },
    })).status()).toBe(201);
    const duplicate = await send('/api/admin/admins', { ...admin, email });
    expect(duplicate.status()).toBe(409);
    await expect(duplicate.json()).resolves.toMatchObject({ error: { code: 'CANDIDATE_EMAIL' } });
    expect((await send('/api/admin/account/password', {
      currentPassword: 'wrong', newPassword: admin.password, confirm: admin.confirmPassword,
    })).status()).toBe(422);

    const candidateCookie = (await candidate.storageState()).cookies[0];
    const logout = await staff.post('/api/admin/auth/logout', {
      headers: { origin, cookie: [token, candidateCookie].map((cookie) => cookie!.name + '=' + cookie!.value).join('; ') },
    });
    expect(logout.status()).toBe(204);
    expect(logout.headers()['set-cookie']).toContain(adminCookieName());
    expect(logout.headers()['set-cookie']).not.toContain(authCookieName());
    expect((await staff.get('/api/admin/auth/me')).status()).toBe(401);
    expect((await candidate.get('/api/auth/me')).status()).toBe(200);
  } finally {
    await Promise.all([staff.dispose(), candidate.dispose()]);
  }
});
