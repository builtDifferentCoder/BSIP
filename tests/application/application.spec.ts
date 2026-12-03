import { randomUUID } from 'node:crypto';
import { expect, test as base, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { requireDatabaseUrl } from '../../src/lib/env';
import { createDatabase } from '../../src/server/db/connection';
import { applications, loginAttempts, users } from '../../src/server/db/schema';
import { applicationFixture } from '../../src/features/application/__tests__/fixtures';

const password = 'CandidateFixture123';
const test = base.extend<{ email: string }>({
  email: async ({ page, baseURL }, run) => {
    const email = 'apply-test-' + randomUUID() + '@example.invalid';
    const response = await page.request.post('/api/auth/signup', {
      headers: { Origin: baseURL ?? '' },
      data: { fullName: 'Application Test', email, password, confirmPassword: password },
    });
    expect(response.status()).toBe(201);
    const { user } = await response.json();
    try { await run(email); }
    finally {
      const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL'));
      try {
        await db.transaction(async (tx) => {
          await tx.delete(applications).where(eq(applications.userId, user.id));
          await tx.delete(loginAttempts).where(eq(loginAttempts.email, email));
          await tx.delete(users).where(eq(users.id, user.id));
        });
      } finally { await pool.end(); }
    }
  },
});

test.use({ actionTimeout: 12_000, navigationTimeout: 20_000 });

const nameInput = (page: Page) => page.getByRole('textbox', { name: 'Full name', exact: true });
const saveButton = (page: Page) => page.getByRole('button', { name: 'Save', exact: true }).first();
const logoutButton = (page: Page) => page.getByRole('button', { name: 'Log out', exact: true });

async function openApply(page: Page) {
  await page.goto('/apply');
  await expect(saveButton(page)).toBeEnabled();
}

async function login(page: Page, email: string) {
  await page.goto('/login?next=/apply');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/apply$/);
  await expect(saveButton(page)).toBeEnabled();
}

async function localKeys(page: Page) {
  return page.evaluate(async () => {
    const files = await new Promise<string[]>((resolve, reject) => {
      const request = indexedDB.open('basip-application');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('files');
        const keys = tx.objectStore('files').getAllKeys();
        keys.onsuccess = () => resolve(keys.result.map(String));
        keys.onerror = () => reject(keys.error);
        tx.oncomplete = () => db.close();
      };
    });
    return [...Object.keys(localStorage), ...files].filter((key) => key.startsWith('basip:'));
  });
}

test('save, cancel logout, save and log out, and discard on explicit logout', async ({ page, context, email }) => {
  await openApply(page);
  await nameInput(page).fill('Saved draft');
  await saveButton(page).click();
  await expect(page.getByText(/^Saved at /).first()).toBeVisible();
  await logoutButton(page).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await login(page, email);
  await expect(nameInput(page)).toHaveValue('Saved draft');

  await nameInput(page).fill('Save before logout');
  await logoutButton(page).click();
  const dialog = page.getByRole('dialog', { name: 'Save your changes?' });
  await expect(dialog.getByRole('button', { name: 'Save and log out' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(logoutButton(page)).toBeFocused();
  await expect(nameInput(page)).toHaveValue('Save before logout');
  await logoutButton(page).click();
  await dialog.getByRole('button', { name: 'Save and log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await login(page, email);
  await expect(nameInput(page)).toHaveValue('Save before logout');

  const second = await context.newPage();
  await openApply(second);
  await nameInput(page).fill('Discard this change');
  await expect.poll(() => localKeys(page)).not.toEqual([]);
  await logoutButton(page).click();
  await dialog.getByRole('button', { name: 'Log out without saving' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(second).toHaveURL(/\/login$/);
  expect(await localKeys(page)).toEqual([]);
  await login(page, email);
  await expect(nameInput(page)).toHaveValue('Save before logout');
});

test('offline reload restores a draft and offline logout keeps the dialog open', async ({ page, context, email }) => {
  expect(email).toBeTruthy();
  await openApply(page);
  await expect.poll(() => page.evaluate(async () => Boolean(
    (await (await caches.open('basip-apply-v1')).match('/apply')) && navigator.serviceWorker.controller,
  ))).toBe(true);
  await context.setOffline(true);
  try {
    await nameInput(page).fill('Typed offline');
    await expect.poll(() => localKeys(page)).not.toEqual([]);
    await page.reload();
    await expect(nameInput(page)).toHaveValue('Typed offline');
    await expect(page.getByText('We restored changes you had not saved yet.')).toBeVisible();
    await logoutButton(page).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Save and log out' }).click();
    await expect(dialog.getByRole('alert')).toContainText('you appear to be offline');
    await expect(page).toHaveURL(/\/apply$/);
    await dialog.press('Escape');
    await expect(logoutButton(page)).toBeFocused();
  } finally { await context.setOffline(false); }
  await expect(page.getByText('You are back online — tap Save to store your changes').first()).toBeVisible();
  await page.getByRole('button', { name: 'Save now' }).click();
  await expect(page.getByText(/^Saved at /).first()).toBeVisible();
});

test('a large photo is compressed, signed at its final size and recovered after reload', async ({ page, email }) => {
  expect(email).toBeTruthy();
  await openApply(page);
  let uploadSize = 0;
  let transfers = 0;
  await page.route('**/api/uploads/sign', async (route) => {
    uploadSize = route.request().postDataJSON().bytes;
    await route.fulfill({ json: {
      cloudName: 'basip-fixture', apiKey: 'fixture-key', resourceType: 'auto', signature: 'fixture-signature',
      uploadParams: { public_id: 'basip/fixture/photo', type: 'authenticated', overwrite: false, timestamp: 1 },
    } });
  });
  await page.route('https://api.cloudinary.com/v1_1/basip-fixture/auto/upload', async (route) => {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
    if (route.request().method() === 'OPTIONS') { await route.fulfill({ headers: cors }); return; }
    if (++transfers === 1) { await route.abort('connectionreset'); return; }
    const multipart = route.request().postDataBuffer();
    expect(multipart?.includes(Buffer.from('filename="large-photo.jpg"'))).toBe(true);
    expect(multipart?.includes(Buffer.from('fixture-signature'))).toBe(true);
    await route.fulfill({ headers: cors, json: {
      public_id: 'basip/fixture/photo', secure_url: 'https://res.cloudinary.com/basip-fixture/image/authenticated/photo',
      format: 'jpg', bytes: uploadSize, resource_type: 'image',
    } });
  });
  await nameInput(page).fill('Image recovery');
  const inputSize = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1200;
    const context = canvas.getContext('2d')!;
    const frame = context.createImageData(1200, 1200);
    let seed = 10;
    for (let index = 0; index < frame.data.length; index += 4) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      frame.data[index] = seed & 255;
      frame.data[index + 1] = (seed >>> 8) & 255;
      frame.data[index + 2] = (seed >>> 16) & 255;
      frame.data[index + 3] = 255;
    }
    context.putImageData(frame, 0, 0);
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((data) => resolve(data!)));
    const file = new File([blob, new Uint8Array(Math.max(0, 5 * 1024 * 1024 - blob.size))], 'large-photo.png', { type: 'image/png' });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    const input = document.getElementById('personal.photo') as HTMLInputElement;
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return file.size;
  });
  expect(inputSize).toBe(5 * 1024 * 1024);
  await expect.poll(() => uploadSize).toBeGreaterThan(0);
  await expect.poll(() => transfers).toBe(2);
  await expect(page.getByText('Uploaded. Save to keep your changes.')).toBeVisible();
  expect(uploadSize).toBeLessThanOrEqual(500 * 1024);
  const longEdge = await page.evaluate(async () => {
    const file = await new Promise<File>((resolve, reject) => {
      const open = indexedDB.open('basip-application');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('files');
        const listing = tx.objectStore('files').getAll();
        listing.onsuccess = () => resolve(listing.result[0][0]);
        listing.onerror = () => reject(listing.error);
        tx.oncomplete = () => db.close();
      };
    });
    const image = await createImageBitmap(file);
    const size = Math.max(image.width, image.height);
    image.close();
    return size;
  });
  expect(longEdge).toBeLessThanOrEqual(800);
  await page.reload();
  await expect(nameInput(page)).toHaveValue('Image recovery');
  await expect(page.getByText(/large-photo\.png · \d+ KB/)).toBeVisible();
  await logoutButton(page).click();
  await page.getByRole('button', { name: 'Log out without saving' }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await localKeys(page)).toEqual([]);
});

test('session expiry keeps the backup available after the same user logs in again', async ({ page, context, email }) => {
  await openApply(page);
  await nameInput(page).fill('Survives session expiry');
  await context.clearCookies();
  await saveButton(page).click();
  const signIn = page.getByRole('link', { name: 'Log in again to save' });
  await expect(signIn).toBeVisible();
  await signIn.click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(nameInput(page)).toHaveValue('Survives session expiry');
  await expect(page.getByText('We restored changes you had not saved yet.')).toBeVisible();
});

test('a stale version can keep local changes or load the saved copy', async ({ page, context, email }) => {
  expect(email).toBeTruthy();
  await openApply(page);
  const second = await context.newPage();
  await openApply(second);
  await nameInput(page).fill('First version');
  await saveButton(page).click();
  await expect(page.getByText(/^Saved at /).first()).toBeVisible();
  await nameInput(second).fill('Other tab version');
  await saveButton(second).click();
  await expect(second.getByText(/Another tab or device/)).toBeVisible();
  await second.getByRole('button', { name: 'Keep mine' }).click();
  await expect(second.getByText(/^Saved at /).first()).toBeVisible();
  await nameInput(page).fill('Stale edit');
  await saveButton(page).click();
  await page.getByRole('button', { name: 'Load saved version', exact: true }).click();
  await expect(nameInput(page)).toHaveValue('Other tab version');
});

test('eligibility, declaration and submission navigate to the voucher', async ({ page, email }) => {
  expect(email).toBeTruthy();
  const values = applicationFixture('udc-it');
  values.declarationAccepted = false;
  await page.route('**/api/application', (route) => route.fulfill({
    json: { application: { data: values, version: 1, status: 'draft', lastSavedAt: new Date().toISOString() } },
  }));
  let submitted = false;
  let attempts = 0;
  await page.route('**/api/application/submit', (route) => {
    if (++attempts === 1) return route.fulfill({
      status: 422, json: { error: { message: 'Check the highlighted fields.', fields: [
        { path: 'personal.mobile', message: 'Confirm your mobile number.' },
      ] } },
    });
    submitted = route.request().postDataJSON().values.declarationAccepted === true;
    return route.fulfill({ status: 201, json: { voucher: { voucherNo: 'TEST-2026-000001' } } });
  });
  await page.route('**/voucher*', (route) => route.fulfill({
    contentType: 'text/html', body: '<h2>Application submitted</h2>',
  }));
  await openApply(page);
  await expect(page.getByRole('heading', { name: /Test Centers/ })).toBeVisible();
  await expect(page.getByLabel('Test center')).toHaveValue('Lahore');
  await page.getByRole('button', { name: 'Check My Eligibility' }).click();
  await expect(page.locator('.terms li')).toHaveCount(19);
  await page.getByLabel(/I have read and agree/).check();
  await page.getByRole('button', { name: 'Submit Application' }).click();
  await expect(page.getByText('Confirm your mobile number.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Mobile number' })).toBeFocused();
  await page.getByRole('button', { name: 'Submit Application' }).click();
  await expect(page).toHaveURL(/\/voucher$/);
  expect(submitted).toBe(true);
});

test('submitted applications keep locked fields visible and send updates for editable fields', async ({ page, email }) => {
  expect(email).toBeTruthy();
  const values = applicationFixture('udc-it');
  const view = { application: { data: values, version: 2, status: 'submitted', lastSavedAt: new Date().toISOString() } };
  let savedMobile = '';
  await page.route('**/api/application', (route) => {
    if (route.request().method() === 'PATCH') {
      const patch = route.request().postDataJSON();
      expect(patch.version).toBe(2);
      expect(patch.values).not.toHaveProperty('posts');
      expect(patch.values.personal).not.toHaveProperty('cnic');
      savedMobile = patch.values.personal.mobile;
      return route.fulfill({ json: { application: {
        ...view.application, version: 3, data: { ...values, personal: { ...values.personal, mobile: savedMobile } },
      } } });
    }
    return route.fulfill({ json: view });
  });
  await page.goto('/apply');
  await expect(page.getByRole('heading', { name: 'Application submitted' })).toBeVisible();
  await expect(nameInput(page)).toBeDisabled();
  await expect(nameInput(page)).toHaveValue('Candidate Example');
  await expect(page.getByRole('link', { name: 'View voucher' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check My Eligibility' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Mobile number' }).fill('03021234567');
  await page.getByRole('button', { name: 'Update application' }).first().click();
  await expect(page.getByText(/^Saved at /).first()).toBeVisible();
  expect(savedMobile).toBe('03021234567');
});
