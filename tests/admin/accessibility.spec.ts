import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { loadAdminSeedEnv } from '../../src/lib/env';

test('admin login, dashboard, applicant detail and staff list pass axe', async ({ page }) => {
  const findings: { section: string; violations: { id: string; targets: string[][] }[] }[] = [];
  const check = async (section: string) => {
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    if (results.violations.length) {
      findings.push({
        section,
        violations: results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target.map(String)) })),
      });
    }
  };

  await page.goto('/admin/login');
  await expect(page.getByRole('heading', { name: 'Admin login' })).toBeVisible();
  await check('Admin login');
  const { ADMIN_SEED_EMAIL, ADMIN_SEED_PASSWORD } = loadAdminSeedEnv();
  await page.getByLabel('Email').fill(ADMIN_SEED_EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(ADMIN_SEED_PASSWORD);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'Applicants by voucher status' })).toBeVisible();
  await check('Dashboard');

  await page.getByRole('link', { name: 'Applicants', exact: true }).click();
  await page.locator('table .applicant-name').first().click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Candidate account' })).toBeVisible();
  await check('Applicants with detail dialog');
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Admins', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Add admin' })).toBeVisible();
  await check('Admins');
  expect(findings).toEqual([]);
});
