import { eq } from 'drizzle-orm';
import { createDatabase } from '../../src/server/db/connection';
import { users } from '../../src/server/db/schema';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { adminIsolatedFixturesEnabled, loadAdminAuthEnv, loadAdminSeedEnv, requireDatabaseUrl } from '../../src/lib/env';

async function signIn(page: Page) {
  const { ADMIN_SEED_EMAIL, ADMIN_SEED_PASSWORD } = loadAdminSeedEnv();
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(ADMIN_SEED_EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(ADMIN_SEED_PASSWORD);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test('admin login throttles failed attempts for the same email and IP', async ({ request, baseURL }) => {
  const email = 'missing-admin-' + randomUUID() + '@example.invalid';
  const send = () => request.post('/api/admin/auth/login', {
    headers: { origin: String(baseURL) }, data: { email, password: 'IncorrectPassword123' },
  });
  for (let i = 0; i < loadAdminAuthEnv().LOGIN_MAX_ATTEMPTS; i++) expect((await send()).status()).toBe(401);
  const throttled = await send();
  expect(throttled.status()).toBe(429);
  expect(Number(throttled.headers()['retry-after'])).toBeGreaterThan(0);
});

test.describe('isolated seeded workflow', () => {
  test.skip(!adminIsolatedFixturesEnabled(), 'Requires an isolated candidate and admin fixture database.');

  test('the Unverified table previews receipts, approves or rejects, and updates the candidate voucher', async ({ page, playwright, baseURL }) => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/Yo53oIAAAAASUVORK5CYII=', 'base64');
    await page.route('https://*.r2.cloudflarestorage.com/**', (route) => route.fulfill({ contentType: 'image/png', body: png }));
    await signIn(page);
    await page.getByRole('link', { name: 'Applicants', exact: true }).click();
    const unverified = page.getByRole('button', { name: /^Unverified \(2\)$/ });
    await unverified.click();
    const ready = page.getByRole('row').filter({ hasText: 'Ready Candidate' });
    const underpaid = page.getByRole('row').filter({ hasText: 'Underpaid Candidate' });
    await expect(ready).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await ready.getByRole('button', { name: 'Ready Candidate' }).click();
    const details = page.getByRole('dialog', { name: 'Ready Candidate' });
    await expect(details.getByText('✓ Amount paid covers voucher total', { exact: false })).toBeVisible();
    const pdfLink = await details.getByRole('link', { name: 'Download voucher PDF' }).getAttribute('href');
    await details.getByRole('button', { name: 'Close application' }).click();
    await ready.getByRole('button', { name: 'View receipt' }).click();
    const viewer = page.getByRole('dialog', { name: 'Uploaded receipt' });
    await viewer.getByRole('button', { name: 'Zoom in' }).click();
    await viewer.getByRole('button', { name: 'Rotate 90°' }).click();
    await expect(viewer.getByRole('img')).toHaveAttribute('style', /rotate\(90deg\).*125%/);
    await page.keyboard.press('Escape');

    const candidate = await playwright.request.newContext({ baseURL });
    const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL'));
    try {
      const [fixture] = await db.select({ cnic: users.cnic }).from(users)
        .where(eq(users.email, 'correct@example.invalid'));
      expect(fixture?.cnic).toBeTruthy();
      const cnic = fixture?.cnic ?? '';
      expect((await candidate.post('/api/auth/login', {
        headers: { origin: String(baseURL) }, data: { cnic, password: 'CandidatePassword123' },
      })).status()).toBe(200);
      const [staffPdf, userPdf] = await Promise.all([page.request.get(pdfLink!), candidate.get('/api/vouchers/me/pdf')]);
      expect(staffPdf.status()).toBe(200);
      expect(staffPdf.headers()['content-disposition']).toBe(userPdf.headers()['content-disposition']);
      expect(staffPdf.headers()['content-disposition']).toContain('BASIP-TEST-correct');

      await ready.getByRole('button', { name: 'Approve', exact: true }).click();
      await page.getByRole('dialog', { name: 'Approve payment for Ready Candidate?' }).getByRole('button', { name: 'Approve', exact: true }).click();
      await expect(ready).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Unverified \(1\)$/ })).toBeVisible();

      const verifyAgain = await page.request.post(pdfLink!.replace(/\/pdf$/, '/verify'), { headers: { origin: String(baseURL) }, data: {} });
      expect(verifyAgain.status()).toBe(409);
      await underpaid.getByRole('button', { name: 'Reject', exact: true }).click();
      const rejection = page.getByRole('dialog', { name: 'Reject payment for Underpaid Candidate?' });
      await expect(rejection.getByRole('button', { name: 'Reject', exact: true })).toBeDisabled();
      await rejection.getByRole('combobox', { name: 'Reason for rejection' }).selectOption('OTHER');
      await rejection.getByRole('textbox', { name: 'Please specify the reason' }).fill('The receipt amount is below the voucher total.');
      await rejection.getByRole('button', { name: 'Reject', exact: true }).click();
      await expect(underpaid).toHaveCount(0);
      await page.getByRole('button', { name: /^Rejected \(1\)$/ }).click();
      await expect(underpaid.getByText('Rejected', { exact: true })).toBeVisible();
      await page.goto('/login');
      await page.getByLabel('CNIC number').fill(cnic);
      await page.locator('input[name="password"]').fill('CandidatePassword123');
      await page.getByRole('button', { name: 'Log in', exact: true }).click();
      await expect(page.getByText('Payment verified.', { exact: true })).toBeVisible();
      await page.goto('/voucher');
      await expect(page.getByText('Payment verified.', { exact: true })).toBeVisible();
    } finally {
      await Promise.all([candidate.dispose(), pool.end()]);
    }
  });

  test('changing the seeded admin password removes the default warning', async ({ page }) => {
    await signIn(page);
    const warning = page.getByText('You are using the default password. Change it in My account.');
    await expect(warning).toBeVisible();
    await page.getByRole('link', { name: 'My account' }).click();
    const { ADMIN_SEED_PASSWORD } = loadAdminSeedEnv();
    await page.getByLabel('Current password').fill(ADMIN_SEED_PASSWORD);
    await page.getByLabel('New password', { exact: true }).fill('ChangedTestPassword123');
    await page.getByLabel('Confirm new password').fill('ChangedTestPassword123');
    await page.getByRole('button', { name: 'Change password', exact: true }).click();
    await expect(page.getByText('Password changed.')).toBeVisible();
    await expect(warning).toHaveCount(0);
  });
});
