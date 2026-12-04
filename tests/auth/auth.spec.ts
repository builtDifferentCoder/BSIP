import { randomUUID } from 'node:crypto';
import { expect as browserExpect, test as base } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { decodeJwt, SignJWT } from 'jose';
import { authCookieName, loadAuthEnv, publicEnv, requireDatabaseUrl } from '../../src/lib/env';
import { createDatabase } from '../../src/server/db/connection';
import { applications, loginAttempts, users } from '../../src/server/db/schema';

import { candidateCnic } from '../candidate-cnic';
import { formatCnic } from '../../src/features/application/schema/cnic';

const expect = browserExpect.configure({ timeout: 25_000 });
const test = base.extend<{ candidate: { fullName: string; cnic: string; mobile: string; email: string; password: string; confirmPassword: string } }>({
  candidate: async ({}, provide) => {
    const password = 'CandidateFixture123';
    const email = `auth-test-${randomUUID()}@example.invalid`;
    const cnic = candidateCnic(email);
    try {
      await provide({ email, cnic, mobile: '03001234567', fullName: 'Test Candidate', password, confirmPassword: password });
    } finally {
      const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL'));
      try {
        await db.transaction(async (tx) => {
          const [account] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
          if (account) await tx.delete(applications).where(eq(applications.userId, account.id));
          await tx.delete(loginAttempts).where(eq(loginAttempts.cnic, cnic));
          await tx.delete(loginAttempts).where(eq(loginAttempts.cnic, candidateCnic('unknown-' + email)));
          await tx.delete(users).where(eq(users.email, email));
        });
      } finally {
        await pool.end();
      }
    }
  },
});

test('requires sign-in, carries the apply destination through signup, and logs out', async ({ page, candidate }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Start application' }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fapply$/);
  await expect(page.getByText('Personal Information')).toHaveCount(0);
  await page.getByRole('link', { name: 'Create one' }).click();
  await expect(page).toHaveURL(/\/signup\?next=%2Fapply$/);
  const signupFields = page.locator('.auth-card input');
  await expect.poll(() => signupFields.evaluateAll((fields) => fields.map((field) => field.getAttribute('name'))))
    .toEqual(['fullName', 'cnic', 'mobile', 'email', 'password', 'confirmPassword']);
  await page.getByLabel('Full name').fill(candidate.fullName);
  await page.getByLabel('CNIC number').fill(formatCnic(candidate.cnic));
  await page.getByLabel('Mobile number').fill(candidate.mobile);
  await page.getByLabel('Email').fill(candidate.email);
  await page.getByLabel('Password', { exact: false }).first().fill(candidate.password);
  await page.getByLabel('Confirm password').fill(candidate.confirmPassword);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/apply(?:\/personal)?$/);
  await expect(page.getByRole('heading', { name: /Personal Information/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Application progress' }).getByText('Posts Applied For')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Posts Applied For' })).toHaveCount(0);
  await expect(page.locator('header')).toContainText(candidate.fullName);
  await expect(page.getByLabel('CNIC number')).toHaveValue(formatCnic(candidate.cnic));
  await expect(page.getByLabel('CNIC number')).toHaveJSProperty('readOnly', true);
  await expect(page.getByText('From your account')).toBeVisible();
  await page.getByLabel('Full name').fill('Recovered candidate draft');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/apply');
  await expect(page).toHaveURL(/\/login\?next=%2Fapply$/);
  await page.getByLabel('CNIC number').fill(candidate.cnic);
  await page.locator('input[name="password"]').fill(candidate.password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByLabel('Full name')).toHaveValue('Recovered candidate draft');
  await expect(page.getByLabel('CNIC number')).toHaveValue(formatCnic(candidate.cnic));
});

test('enforces credentials, Origin, permissions, throttle and token integrity', async ({ request, baseURL, candidate }) => {
  const headers = { Origin: baseURL ?? '' };
  const send = (route: string, data: unknown, origin = headers.Origin) => request.post('/api/auth/' + route, {
    headers: { Origin: origin }, data,
  });

  expect((await request.get('/api/auth/me')).status()).toBe(401);
  expect((await request.get('/apply/form-script', { maxRedirects: 0 })).status()).toBe(401);
  expect((await send('signup', candidate, 'https://other.example.invalid')).status()).toBe(403);
  expect((await send('signup', { ...candidate, role: 'admin' })).status()).toBe(422);
  expect((await send('signup', { ...candidate, cnic: '0123456789012' })).status()).toBe(422);
  expect((await send('signup', { ...candidate, mobile: '12345678901' })).status()).toBe(422);
  const signup = await send('signup', { ...candidate, cnic: formatCnic(candidate.cnic) });
  expect(signup.status()).toBe(201);
  const result = await signup.json();
  expect(result).toMatchObject({ user: { email: candidate.email, role: 'user' } });
  expect(Object.keys(result)).toEqual(['user']);
  const cookie = signup.headers()['set-cookie'];
  expect(/;\s*HttpOnly/i.test(cookie)).toBe(true);
  expect(/;\s*SameSite=Lax/i.test(cookie)).toBe(true);
  expect(/;\s*Path=\//i.test(cookie)).toBe(true);
  expect((await request.get('/api/auth/me')).status()).toBe(200);
  expect((await request.get('/admin', { maxRedirects: 0 })).status()).toBe(307);
  const duplicate = await send('signup', { ...candidate, email: 'duplicate-' + candidate.email });
  expect(duplicate.status()).toBe(409);
  expect(await duplicate.json()).toMatchObject({ error: { code: 'CNIC_IN_USE' } });
  const duplicateEmail = await send('signup', { ...candidate, cnic: candidateCnic('duplicate-' + candidate.email) });
  expect(duplicateEmail.status()).toBe(409);
  expect(await duplicateEmail.json()).toMatchObject({ error: { code: 'EMAIL_IN_USE' } });
  const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL'));
  try {
    const [stored] = await db.select({ cnic: users.cnic, mobile: users.mobile }).from(users).where(eq(users.email, candidate.email));
    expect(stored).toEqual({ cnic: candidate.cnic, mobile: candidate.mobile });
  } finally { await pool.end(); }
  expect((await request.get('/apply/form-script')).status()).toBe(200);
  expect((await request.post('/api/auth/logout', { headers })).status()).toBe(204);
  expect((await request.get('/api/auth/me')).status()).toBe(401);

  const bad = { cnic: candidate.cnic, password: 'incorrect' };
  const unknown = await send('login', { cnic: candidateCnic('unknown-' + candidate.email), password: candidate.password });
  expect(unknown.status()).toBe(401);
  expect(await unknown.json()).toMatchObject({ error: { message: 'CNIC or password is not correct' } });
  expect((await send('login', { cnic: candidate.email, password: candidate.password })).status()).toBe(422);
  const wrong = await send('login', bad);
  expect(wrong.status()).toBe(401);
  expect(await wrong.json()).toMatchObject({ error: { message: 'CNIC or password is not correct' } });
  expect((await send('login', { cnic: formatCnic(candidate.cnic), password: candidate.password })).status()).toBe(200);
  const login = await send('login', { cnic: candidate.cnic, password: candidate.password });
  expect(login.status()).toBe(200);
  expect((await request.get('/api/auth/me')).status()).toBe(200);

  const valid = login.headers()['set-cookie'].split(';')[0].split('=')[1];
  expect(decodeJwt(valid)).not.toHaveProperty('cnic');
  const [header, payload, signature] = valid.split('.');
  const tampered = [header, payload, (signature[0] === 'a' ? 'b' : 'a') + signature.slice(1)].join('.');
  const settings = loadAuthEnv();
  const now = Math.floor(Date.now() / 1000);
  const name = publicEnv.NEXT_PUBLIC_APP_NAME;
  const expired = await new SignJWT({ email: candidate.email, role: 'user' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setSubject(result.user.id)
    .setIssuer(name).setAudience(name).setIssuedAt(now - 120).setExpirationTime(now - 1)
    .sign(new TextEncoder().encode(settings.JWT_SECRET));
  for (const token of [tampered, expired]) {
    expect((await request.get('/api/auth/me', {
      headers: { Cookie: authCookieName() + '=' + token },
    })).status()).toBe(401);
  }

  for (let attempt = 1; attempt < settings.LOGIN_MAX_ATTEMPTS; attempt++) {
    expect((await send('login', bad)).status()).toBe(401);
  }
  const blocked = await send('login', { cnic: candidate.cnic, password: candidate.password });
  expect(blocked.status()).toBe(429);
  expect(Number(blocked.headers()['retry-after'])).toBeGreaterThan(0);
});
