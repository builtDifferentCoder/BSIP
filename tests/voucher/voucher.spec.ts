import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect as browserExpect, test, type APIRequestContext } from '@playwright/test';
import { and, eq } from 'drizzle-orm';
import { candidateCnic } from '../candidate-cnic';
import { applicationFixture } from '../../src/features/application/__tests__/fixtures';
import { publicEnv, requireDatabaseUrl } from '../../src/lib/env';
import { createDatabase } from '../../src/server/db/connection';
import { applications, users, vouchers } from '../../src/server/db/schema';
import { voucherFixture } from '../../src/server/voucher/__tests__/fixtures';

const expect = browserExpect.configure({ timeout: 25_000 });

async function signup(request: APIRequestContext, origin: string) {
  const password = 'CandidateFixture123';
  const email = 'voucher-browser-' + randomUUID() + '@example.invalid';
  const cnic = candidateCnic(email);
  const response = await request.post('/api/auth/signup', {
    headers: { Origin: origin }, data: {
      fullName: 'Voucher Test Candidate', email, cnic, mobile: '03001234567',
      password, confirmPassword: password,
    },
  });
  expect(response.status()).toBe(201);
  const { user } = await response.json() as { user: { id: string } };
  return { id: user.id, cnic };
}

test('application submission opens the private voucher, downloads the PDF and shows a receipt awaiting verification', async (
  { page, request, baseURL, playwright }, info,
) => {
  const origin = baseURL ?? '';
  const api = '/api/vouchers/me';
  const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL'));
  const guest = await playwright.request.newContext({ baseURL });
  const accounts: string[] = [];
  try {
    expect((await request.get(api + '/pdf')).status()).toBe(401);
    const { id: userId, cnic } = await signup(page.request, origin);
    accounts.push(userId);
    const otherUser = await signup(guest, origin);
    accounts.push(otherUser.id);

    await page.goto('/dashboard');
    await expect(page.locator('main').getByText('Voucher Test Candidate')).toBeVisible();
    await expect(page.getByText('Not started')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Start application' })).toBeVisible();
    await page.goto('/voucher');
    await expect(page).toHaveURL(/\/apply(?:\/personal)?$/);
    const values = applicationFixture('udc-it');
    values.posts?.push('assistant');
    values.declarationAccepted = false;
    const fixture = voucherFixture();
    const voucherNo = 'TEST-' + randomUUID();
    const feePerPost = publicEnv.NEXT_PUBLIC_FEE_PER_POST;
    const amount = feePerPost * values.posts!.length;
    values.personal!.cnic = cnic;
    const now = new Date();
    const paidOn = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(now);
    const dueDate = new Date(new Date(paidOn).getTime() + 14 * 86_400_000).toISOString().slice(0, 10);

    await page.route('**/api/application', (route) => route.fulfill({
      json: { application: { data: values, version: 1, status: 'draft', lastSavedAt: now.toISOString() } },
    }));
    // The browser drives the submit UI. Seed its submitted state without writing fake locked document rows.
    await page.route('**/api/application/submit', async (route) => {
      expect(route.request().postDataJSON().values.declarationAccepted).toBe(true);
      await db.transaction(async (tx) => {
        const [application] = await tx.insert(applications).values({
          userId, status: 'submitted', fullName: values.personal!.fullName, fatherName: values.personal!.fatherName,
          cnic, submittedAt: now, declarationAcceptedAt: now, data: { personal: { mobile: values.personal!.mobile } },
        }).returning({ id: applications.id });
        await tx.insert(vouchers).values({
          applicationId: application.id, userId, voucherNo, amount, feePerPost, posts: values.posts!,
          bankSnapshot: fixture.bankSnapshot, issuedAt: now, dueDate,
        });
      });
      await route.fulfill({ status: 201, json: { voucher: { voucherNo } } });
    });

    await page.goto('/apply/review');
    await page.getByRole('button', { name: 'Check My Eligibility' }).click();
    await page.getByLabel(/I have read and agree/).check();
    await page.getByRole('button', { name: 'Submit Application' }).click();
    await expect(page).toHaveURL(/\/voucher$/);
    await expect(page.getByRole('heading', { name: 'Payment Voucher', exact: true })).toBeVisible();
    await expect(page.locator('.voucher-preview')).toContainText(voucherNo);
    await expect(page.locator('.voucher-preview')).toContainText('DEMO Bank');
    expect((await guest.get(api + '/pdf')).status()).toBe(404);
    const pdf = await page.request.get(api + '/pdf');
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()['content-type']).toBe('application/pdf');
    expect(pdf.headers()['cache-control']).toBe('no-store');
    expect(pdf.headers()['content-disposition']).toContain(voucherNo + '.pdf');
    expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF');

    const downloading = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download Voucher (PDF)' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe(voucherNo + '.pdf');
    const pdfPath = info.outputPath('payment-voucher.pdf');
    await download.saveAs(pdfPath);
    expect((await readFile(pdfPath)).length).toBeGreaterThan(3000);

    await page.goto('/dashboard');
    await expect(page.getByRole('link', { name: 'View / update application' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'View voucher' })).toBeVisible();
    await page.getByRole('link', { name: 'Upload receipt' }).click();
    await expect(page).toHaveURL(/\/voucher#payment-receipt$/);

    const key = 'basip/' + userId + '/receipt-fixture.pdf';
    await page.route('**/api/uploads/sign', (route) => route.fulfill({ json: {
      key, uploadUrl: 'https://storage.example.invalid/upload', headers: { 'Content-Type': 'application/pdf' },
    } }));
    await page.route('https://storage.example.invalid/upload', async (route) => {
      const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'PUT, OPTIONS', 'Access-Control-Allow-Headers': 'content-type' };
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ headers }); return; }
      expect(route.request().postData()).toContain('%PDF');
      await route.fulfill({ headers, status: 200 });
    });
    const transactionRef = 'REF-' + randomUUID();
    await page.route('**/api/vouchers/me/receipt', async (route) => {
      const payload = route.request().postDataJSON();
      expect(payload).toMatchObject({ transactionRef, paidAmount: amount, paidOn, paymentChannel: 'Bank branch',
        receipt: { key, originalFilename: 'receipt-test.pdf' } });
      // Use the real voucher lifecycle while substituting object verification of the fixture.
      const [updated] = await db.update(vouchers).set({
        status: 'unverified', receiptKey: key, receiptFilename: 'receipt-test.pdf', receiptBytes: 14,
        receiptContentType: 'application/pdf', transactionRef, paidAmount: amount, paidOn,
        paymentChannel: 'Bank branch', receiptSubmittedAt: new Date(),
      }).where(and(eq(vouchers.userId, userId), eq(vouchers.status, 'pending'))).returning({ status: vouchers.status });
      await route.fulfill({ json: updated });
    });
    await page.getByLabel('Transaction / reference no.').fill(transactionRef);
    await page.getByLabel('Amount paid').fill(String(amount));
    await page.getByLabel('Date paid').fill(paidOn);
    await page.getByLabel('Payment channel').selectOption('Bank branch');
    await page.locator('input[id="receipt-input"]').setInputFiles({
      name: 'receipt-test.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
    });
    await expect(page.getByText(/receipt-test\.pdf ·/)).toBeVisible();
    await page.getByRole('button', { name: 'Submit receipt' }).click();
    await expect(page.getByRole('link', { name: 'View receipt' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Receipt received — waiting for verification.')).toBeVisible();
    await expect(page.getByText(transactionRef)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit receipt' })).toHaveCount(0);
    expect((await page.request.post(api + '/receipt', {
      headers: { Origin: origin }, data: {},
    })).status()).toBe(409);
  } finally {
    await guest.dispose();
    try {
      await db.transaction(async (tx) => {
        for (const id of accounts) {
          await tx.delete(vouchers).where(eq(vouchers.userId, id));
          await tx.delete(applications).where(eq(applications.userId, id));
          await tx.delete(users).where(eq(users.id, id));
        }
      });
    } finally { await pool.end(); }
  }
});
