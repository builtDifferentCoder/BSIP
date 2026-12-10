import { expect, test } from '@playwright/test';
import { loadAdminSeedEnv } from '../../src/lib/env';

test('the dashboard shows five charts and status bars open the filtered list', async ({ page, baseURL }) => {
  const { ADMIN_SEED_EMAIL, ADMIN_SEED_PASSWORD } = loadAdminSeedEnv();
  const login = await page.request.post('/api/admin/auth/login', {
    headers: { Origin: baseURL ?? '' },
    data: { email: ADMIN_SEED_EMAIL, password: ADMIN_SEED_PASSWORD },
  });
  expect(login.status()).toBe(200);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin$/);
  for (const title of [
    'Applicants by voucher status', 'Applicants by test centre', 'Applications per post — Technical', 'Applications per post — Non-technical',
    'Applicants by region', 'Registrations over time',
  ]) await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();

  for (const label of ['Registered users', 'Submitted applications', 'Waiting for verification', 'Verified']) {
    await expect(page.locator('.admin-metrics').getByText(label, { exact: true })).toBeVisible();
  }
  await page.locator('path[data-chart-label="Unverified"]').click();
  await expect(page).toHaveURL(/\/admin\/applicants\?status=unverified/);
});
