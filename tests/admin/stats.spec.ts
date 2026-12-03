import { expect, test } from '@playwright/test';
import { loadAdminSeedEnv } from '../../src/lib/env';

test('the dashboard shows five charts and status bars open the filtered list', async ({ page }) => {
  const { ADMIN_SEED_EMAIL, ADMIN_SEED_PASSWORD } = loadAdminSeedEnv();
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(ADMIN_SEED_EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(ADMIN_SEED_PASSWORD);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  for (const title of [
    'Applicants by voucher status', 'Applicants by test centre', 'Applications per post',
    'Applicants by region', 'Registrations over time',
  ]) await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();

  for (const label of ['Registered users', 'Submitted applications', 'Waiting for verification', 'Verified']) {
    await expect(page.locator('.admin-metrics').getByText(label, { exact: true })).toBeVisible();
  }
  await page.locator('path[data-chart-label="Unverified"]').click();
  await expect(page).toHaveURL(/\/admin\/applicants\?status=unverified/);
});
