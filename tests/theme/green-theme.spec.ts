import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { hash } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { applicationFixture } from '../../src/features/application/__tests__/fixtures';
import { applicationSteps } from '../../src/features/application/steps';
import { requireDatabaseUrl } from '../../src/lib/env';
import { createDatabase } from '../../src/server/db/connection';
import { admins, adminAuditLog, adminLoginAttempts, applications, users, vouchers } from '../../src/server/db/schema';
import { voucherFixture } from '../../src/server/voucher/__tests__/fixtures';
import { candidateCnic } from '../candidate-cnic';

// Use grayscale font smoothing in the screenshots so subpixel fringes do not affect palette checks.
test.use({ launchOptions: { args: ['--disable-lcd-text'] } });

const widths = [375, 1280];
const password = 'ThemeFixture123';
const candidateName = 'Theme Sample Candidate';
const voucherNo = 'THEME-SAMPLE-000001';

test('keeps the shared header readable at phone and desktop widths', async ({ page }) => {
  for (const width of [320, 390, 640, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/login', '/admin/login']) {
      await page.goto(path);
      const header = page.getByRole('banner');
      const title = header.getByRole('heading', { level: 1 });
      const basip = header.getByRole('img', { name: 'BASIP logo' });
      const pakistan = header.getByRole('img', { name: 'Government of Pakistan emblem' });
      const logoHeight = width < 640 ? '40px' : '64px';
      await expect(title).toBeVisible();
      await expect(basip).toHaveCSS('height', logoHeight);
      await expect(pakistan).toHaveCSS('height', logoHeight);
      await expect(basip).toHaveJSProperty('complete', true);
      await expect(pakistan).toHaveJSProperty('complete', true);
      const layout = await title.evaluate((heading) => {
        const text = heading.parentElement!;
        const box = text.getBoundingClientRect();
        const left = text.previousElementSibling!.getBoundingClientRect();
        const right = text.nextElementSibling!.getBoundingClientRect();
        return {
          gapBefore: box.left - left.right,
          gapAfter: right.left - box.right,
          width: box.width,
          textOverflow: text.scrollWidth - text.clientWidth,
          pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(layout.gapBefore).toBeGreaterThan(0);
      expect(layout.gapAfter).toBeCloseTo(layout.gapBefore, 1);
      expect(layout.width).toBeGreaterThan(135);
      expect(layout.textOverflow).toBeLessThanOrEqual(1);
      expect(layout.pageOverflow).toBeLessThanOrEqual(1);
    }
  }
});

test('captures the green theme and checks contrast across the candidate and admin portal', async ({ page, baseURL }, info) => {
  test.setTimeout(240_000);
  const suffix = randomUUID();
  const email = 'theme-' + suffix + '@example.invalid';
  const staffEmail = 'theme-staff-' + suffix.slice(0, 6) + '@example.invalid';
  const cnic = candidateCnic(email);
  const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL'));
  let userId: string | undefined;
  let adminId: string | undefined;
  const findings: Array<{ page: string; violations: string[][] }> = [];
  const headers = { Origin: baseURL ?? '' };
  const viewport = (width: number) => page.setViewportSize({ width, height: 960 });

  async function capture(name: string, width: number, locator: ReturnType<Page['locator']>) {
    await expect(locator).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('header')).toHaveCSS('background-color', 'rgb(0, 96, 23)');
    await expect(page.locator('.header-strip')).toHaveCSS('background-color', 'rgb(0, 57, 18)');
    const result = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
    if (result.violations.length) {
      findings.push({ page: name + '-' + width, violations: result.violations.flatMap(({ nodes }) => nodes.map(
        ({ target }) => target.map(String),
      )) });
    }
    await page.screenshot({ path: info.outputPath(name + '-' + width + '.png'), fullPage: name !== 'admin-applicant-modal', animations: 'disabled' });
  }

  try {
    for (const width of widths) {
      await viewport(width);
      for (const [path, title] of [['login', 'Log in'], ['signup', 'Create account'], ['admin/login', 'Admin login']] as const) {
        await page.goto('/' + path);
        await capture(path.replace('/', '-'), width, page.getByRole('heading', { name: title, exact: true }));
      }
    }

    const signup = await page.request.post('/api/auth/signup', {
      headers, timeout: 45_000,
      data: { fullName: candidateName, email, cnic, mobile: '03001234567', password, confirmPassword: password },
    });
    expect(signup.status()).toBe(201);
    const { user } = await signup.json() as { user: { id: string } };
    userId = user.id;
    const values = applicationFixture('tech');
    values.personal = { ...values.personal, fullName: candidateName, cnic };
    values.posts = ['tech-asst-oproom'];
    await page.route('**/api/application', (route) => route.fulfill({
      json: { application: { data: values, version: 1, status: 'draft', lastSavedAt: new Date().toISOString() } },
    }));

    for (const width of widths) {
      await viewport(width);
      for (const step of applicationSteps) {
        await page.goto('/apply/' + step);
        await expect(page).toHaveURL(new RegExp('/apply/' + step + '$'));
        if (step === 'review') await page.getByRole('button', { name: 'Check My Eligibility' }).click();
        const ready = step === 'review' ? page.getByRole('heading', { name: /You are eligible|Eligible with a warning/ }) :
          page.getByRole('button', { name: 'Save & Continue', exact: true });
        await expect(ready).toBeEnabled({ timeout: 25_000 });
        await capture('apply-' + step, width, ready);
      }
    }
    await page.unroute('**/api/application');

    const now = new Date();
    const posts = values.posts;
    const fixture = voucherFixture();
    await db.transaction(async (tx) => {
      const [application] = await tx.insert(applications).values({
        userId: user.id, status: 'submitted', fullName: candidateName, fatherName: 'Sample Parent',
        cnic, posts, province: 'Punjab', district: 'Lahore', testCentre: 'lahore', feeTotal: fixture.feePerPost,
        feePerPost: fixture.feePerPost, submittedAt: now, declarationAcceptedAt: now,
        data: { ...values, personal: { ...values.personal, photo: undefined } },
      }).returning({ id: applications.id });
      await tx.insert(vouchers).values({
        applicationId: application.id, userId: user.id, voucherNo, amount: fixture.feePerPost,
        feePerPost: fixture.feePerPost, posts, bankSnapshot: fixture.bankSnapshot,
        issuedAt: now, dueDate: new Date(now.getTime() + 14 * 86_400_000).toISOString().slice(0, 10),
      });
    });

    for (const width of widths) {
      await viewport(width);
      await page.goto('/voucher');
      await capture('voucher', width, page.locator('.voucher-preview'));
    }
    const pdf = await page.request.get('/api/vouchers/me/pdf', { timeout: 45_000 });
    expect(pdf.status()).toBe(200);
    await writeFile(info.outputPath('voucher.pdf'), await pdf.body());

    const [staff] = await db.insert(admins).values({ email: staffEmail, fullName: 'Theme Sample Admin',
      passwordHash: await hash(password, 8), isSuper: false }).returning({ id: admins.id });
    adminId = staff.id;
    const login = await page.request.post('/api/admin/auth/login', {
      headers, timeout: 45_000, data: { email: staffEmail, password },
    });
    expect(login.status()).toBe(200);
    const applicantsPath = '/admin/applicants?' + new URLSearchParams({ view: 'tiles', q: email });
    for (const width of widths) {
      await viewport(width);
      await page.goto('/admin');
      await capture('admin-dashboard', width, page.getByRole('heading', { name: 'Applicants by voucher status' }));
      await page.goto(applicantsPath);
      await capture('admin-applicants-tiles', width, page.getByRole('heading', { name: candidateName }));
      await page.getByRole('button', { name: 'Open full application' }).click();
      await capture('admin-applicant-modal', width, page.getByRole('dialog').getByRole('heading', { name: 'Candidate account' }));
      await page.keyboard.press('Escape');
    }
    expect(findings).toEqual([]);
  } finally {
    try {
      await db.transaction(async (tx) => {
        if (adminId) {
          await tx.delete(adminAuditLog).where(eq(adminAuditLog.adminId, adminId));
          await tx.delete(adminLoginAttempts).where(eq(adminLoginAttempts.email, staffEmail));
          await tx.delete(admins).where(eq(admins.id, adminId));
        }
        if (userId) {
          await tx.delete(vouchers).where(eq(vouchers.userId, userId));
          await tx.delete(applications).where(eq(applications.userId, userId));
          await tx.delete(users).where(eq(users.id, userId));
        }
      });
    } finally {
      await pool.end();
    }
  }
});
