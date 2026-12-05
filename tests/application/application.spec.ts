import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect as browserExpect, test as base, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { publicEnv, requireDatabaseUrl } from '../../src/lib/env';
import { createDatabase } from '../../src/server/db/connection';
import { applications, loginAttempts, users } from '../../src/server/db/schema';
import { candidateCnic } from '../candidate-cnic';
import type { DraftValues } from '../../src/features/application/schema/draft';
import { applicationFixture, fileRef, technicalFixture } from '../../src/features/application/__tests__/fixtures';

const expect = browserExpect.configure({ timeout: 25_000 });
const password = 'CandidateFixture123';
const test = base.extend<{ email: string }>({
  email: async ({ page, baseURL }, run) => {
    const email = 'apply-test-' + randomUUID() + '@example.invalid';
    let userId: string | undefined;
    try {
      const response = await page.request.post('/api/auth/signup', {
        headers: { Origin: baseURL ?? '' },
        data: { fullName: 'Application Test', cnic: candidateCnic(email), mobile: '03001234567', email, password, confirmPassword: password },
        timeout: 45_000,
      });
      expect(response.status()).toBe(201);
      const { user } = await response.json() as { user: { id: string } };
      userId = user.id;
      await run(email);
    } finally {
      const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL'));
      try {
        await db.transaction(async (tx) => {
          if (!userId) {
            const [account] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
            userId = account?.id;
          }
          if (userId) await tx.delete(applications).where(eq(applications.userId, userId));
          await tx.delete(loginAttempts).where(eq(loginAttempts.cnic, candidateCnic(email)));
          if (userId) await tx.delete(users).where(eq(users.id, userId));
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
  await page.goto('/apply/personal');
  await expect(saveButton(page)).toBeEnabled({ timeout: 40_000 });
}

async function login(page: Page, email: string) {
  await page.goto('/login?next=/apply');
  await page.getByLabel('CNIC number').fill(candidateCnic(email));
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/apply(?:\/personal)?$/);
  await expect(saveButton(page)).toBeEnabled({ timeout: 40_000 });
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
    return [...Object.keys(localStorage), ...files].filter((key) => /^(basip:draft:|basip:files:)/.test(key));
  });
}

test('save, cancel logout, save and log out, and discard on explicit logout', async ({ page, context, email }) => {
  test.setTimeout(240_000);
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
    (await (await caches.open('basip-apply-v1')).match('/apply/personal')) && navigator.serviceWorker.controller,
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
    await expect(page).toHaveURL(/\/apply(?:\/personal)?$/);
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
    const input = document.getElementById('personal.photo-input') as HTMLInputElement;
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
  await page.getByLabel('CNIC number').fill(candidateCnic(email));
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
  await expect(page.getByRole('link', { name: 'View voucher' })).toBeVisible();
  await page.getByRole('link', { name: 'Edit Personal Information' }).click();
  await expect(nameInput(page)).toBeDisabled();
  await expect(nameInput(page)).toHaveValue('Candidate Example');
  await expect(page.getByRole('link', { name: 'View', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check My Eligibility' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Mobile number' }).fill('03021234567');
  await page.getByRole('button', { name: 'Update & Continue' }).first().click();
  await expect(page).toHaveURL(/\/apply\/posts$/);
  expect(savedMobile).toBe('03021234567');
});

test('submitted Card 3 locks eligibility evidence and keeps other rows editable', async ({ page, email }) => {
  expect(email).toBeTruthy();
  const values = applicationFixture('tech-driver');
  values.posts?.push('it-asst');
  values.academics?.push({ level: 'Matric', institute: 'Extra board', obtained: 850, total: 1100 });
  if (values.technical) values.technical.pcaa = {
    holder: true, valid: true, number: 'PCAA-1234', photo: fileRef('pcaa-photo'), validUptoPhoto: fileRef('pcaa-valid'),
  };
  const view = { application: { data: values, version: 2, status: 'submitted', lastSavedAt: new Date().toISOString() } };
  let updated = false;
  await page.route('**/api/application', (route) => {
    if (route.request().method() === 'PATCH') {
      const { values: patch } = route.request().postDataJSON();
      expect(patch).not.toHaveProperty('relevantQualification');
      expect(patch).not.toHaveProperty('driving');
      expect(patch).not.toHaveProperty('technical');
      expect(patch.academics[0]).toEqual(values.academics?.[0]);
      expect(patch.academics[1].institute).toBe('Updated board');
      updated = true;
      return route.fulfill({ json: { application: {
        ...view.application, version: 3, data: { ...values, academics: patch.academics },
      } } });
    }
    return route.fulfill({ json: view });
  });
  await page.goto('/apply/requirements');
  const input = (path: string) => page.locator('[id="' + path + '"]');
  await expect(input('relevantQualification')).toBeDisabled();
  await expect(input('academics.0.institute')).toBeDisabled();
  await expect(page.getByRole('radio', { name: 'B1', exact: true })).toBeDisabled();
  await expect(input('technical.certificate').getByRole('link', { name: 'View' })).toBeVisible();
  await expect(input('technical.pcaa.holder')).toBeDisabled();
  await expect(input('technical.pcaa.number')).toBeDisabled();
  await expect(input('technical.pcaa.photo').getByRole('link', { name: 'View' })).toBeVisible();
  await expect(input('driving.licenceType')).toBeDisabled();
  await expect(input('driving.front').getByRole('link', { name: 'View' })).toBeVisible();
  await expect(input('technical.trainingInstitute')).toBeDisabled();
  await expect(input('techExperience.orgs.0.name')).toBeEditable();
  await expect(input('experience.0.organisation')).toBeEditable();
  await input('academics.1.institute').fill('Updated board');
  await page.getByRole('button', { name: 'Update & Continue' }).click();
  await expect.poll(() => updated).toBe(true);
  await expect(page).toHaveURL(/\/apply\/documents$/);
});


const continueButton = (page: Page) => page.getByRole('button', { name: 'Save & Continue' });
const field = (page: Page, path: string) => page.locator('[id="' + path + '"]');
const draftView = (data: DraftValues, version = 1) => ({
  application: { data, version, status: 'draft', lastSavedAt: new Date().toISOString() },
});

async function mockUploads(page: Page) {
  await page.route('**/api/uploads/sign', (route) => {
    const { fieldPath } = route.request().postDataJSON();
    return route.fulfill({ json: {
      cloudName: 'basip-fixture', apiKey: 'fixture-key', resourceType: 'auto', signature: 'fixture-signature',
      uploadParams: { public_id: fieldPath.replaceAll('.', '-') + '-' + randomUUID(), type: 'authenticated', overwrite: false, timestamp: 1 },
    } });
  });
  await page.route('https://api.cloudinary.com/v1_1/basip-fixture/auto/upload', (route) => {
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ headers });
    const body = route.request().postDataBuffer()?.toString() ?? '';
    const id = body.match(/name="public_id"\r\n\r\n([^\r\n]+)/)?.[1] ?? 'fixture-' + randomUUID();
    const format = body.includes('application/pdf') ? 'pdf' : 'jpg';
    return route.fulfill({ headers, json: {
      public_id: id, secure_url: 'https://example.invalid/file.' + format, format, bytes: 128, resource_type: 'image',
    } });
  });
}

async function attachPdf(page: Page, path: string, name: string) {
  await field(page, path + '-input').setInputFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') });
  await expect(page.getByText(name, { exact: false }).first()).toBeVisible();
}

test('a new candidate submits B1 and B2 post streams with a B2 qualification, a CGPA, and no supporting documents', async ({ page, email }) => {
  expect(email).toBeTruthy();
  let saved: ReturnType<typeof draftView> | undefined;
  await page.route('**/api/application', (route) => route.fulfill({ json: saved ?? { application: null } }));
  await page.route('**/api/application/draft', (route) => {
    const { values } = route.request().postDataJSON();
    saved = draftView(values, (saved?.application.version ?? 0) + 1);
    return route.fulfill({ json: saved });
  });
  await mockUploads(page);
  await openApply(page);

  await continueButton(page).click();
  await expect(field(page, 'personal.fullName')).toBeFocused();
  await expect(page.getByRole('link', { name: 'Review', exact: true })).toHaveCount(0);
  await nameInput(page).fill('Application Candidate');
  await field(page, 'personal.fatherName').fill('Parent Example');
  await field(page, 'personal.dateOfBirth').fill('2003-06-10');
  await expect(field(page, 'personal.cnic')).toHaveJSProperty('readOnly', true);
  await field(page, 'personal.gender').selectOption('Female');
  await expect(field(page, 'personal.mobile')).toHaveValue('03001234567');
  await expect(field(page, 'personal.email')).toHaveValue(email);
  await expect(field(page, 'personal.mobile')).toBeEditable();
  await expect(field(page, 'personal.email')).toBeEditable();
  await field(page, 'personal.domicile').fill('Lahore');
  await field(page, 'personal.photo-input').setInputFiles({
    name: 'photo.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j6ioAAAAASUVORK5CYII=', 'base64'),
  });
  const address = (name: string) => field(page, 'personal.address.' + name);
  await expect(address('city')).toBeDisabled();
  await address('permanentAddress').fill('House 12, Street 7');
  await address('tehsil').fill('Model Town');
  await address('province').selectOption('Punjab');
  await address('city').selectOption('Lahore');
  await address('district').selectOption('Lahore');
  await address('province').selectOption('Sindh');
  await expect(address('city')).toHaveValue('');
  await expect(address('district')).toHaveValue('');
  await address('province').selectOption('Punjab');
  await address('city').selectOption('Lahore');
  await address('district').selectOption('Lahore');
  await address('sameAsPermanent').check();
  await expect(address('temporaryAddress')).toHaveJSProperty('readOnly', true);
  await address('permanentAddress').fill('House 13, Street 7');
  const composed = 'House 13, Street 7, Model Town, Lahore, Lahore, Punjab';
  await expect(address('temporaryAddress')).toHaveValue(composed);
  await address('sameAsPermanent').uncheck();
  await expect(address('temporaryAddress')).toBeEditable();
  await expect(address('temporaryAddress')).toHaveValue(composed);
  await address('sameAsPermanent').check();
  await continueButton(page).click();
  await expect(page).toHaveURL(/\/apply\/posts$/);

  const streams = page.getByRole('group', { name: /Licence streams for Technical Assistant \(Operation Room\)/ });
  const opsStreams = page.getByRole('group', { name: /Licence streams for Technical Assistant \(Ops Investigator\)/ });
  for (const group of [streams, opsStreams]) {
    for (const name of ['B1', 'B2']) {
      const checkbox = group.getByRole('checkbox', { name, exact: true });
      await expect(checkbox).toBeVisible();
      await expect(checkbox).toBeDisabled();
    }
  }
  await page.locator('#post-tech-asst-ops').check();
  await expect(opsStreams.getByRole('checkbox', { name: 'B1', exact: true })).toBeEnabled();
  await expect(opsStreams.getByRole('checkbox', { name: 'B2', exact: true })).toBeEnabled();
  await page.locator('#post-tech-asst-ops').uncheck();
  await page.locator('#post-tech-asst-oproom').check();
  await expect(page.locator('#post-tech-sup-fdr')).toBeEnabled();
  await field(page, 'testCenter').selectOption({ label: 'Lahore' });
  await expect(field(page, 'testCenter').locator('optgroup[label="Punjab"] option[value="lahore"]')).toHaveCount(1);
  await page.getByRole('link', { name: 'Back', exact: true }).click();
  await expect(address('temporaryAddress')).toHaveValue(composed);
  await continueButton(page).click();
  await expect(page.locator('#post-tech-asst-oproom')).toBeChecked();
  await expect(field(page, 'testCenter')).toHaveValue('lahore');
  await continueButton(page).click();
  await expect(page.getByText(/Select B1, B2 or both for Technical Assistant/)).toBeVisible();
  await streams.getByRole('checkbox', { name: 'B1', exact: true }).check();
  await page.locator('#post-tech-sup-fdr').check();
  await page.locator('#post-tech-asst-oproom').uncheck();
  await expect(streams.getByRole('checkbox', { name: 'B1', exact: true })).toBeDisabled();
  await expect(streams.getByRole('checkbox', { name: 'B1', exact: true })).not.toBeChecked();
  await page.locator('#post-tech-asst-oproom').check();
  await expect(streams.getByRole('checkbox', { name: 'B1', exact: true })).not.toBeChecked();
  await streams.getByRole('checkbox', { name: 'B1', exact: true }).check();
  await streams.getByRole('checkbox', { name: 'B2', exact: true }).check();
  await page.locator('#post-tech-sup-fdr').uncheck();
  await continueButton(page).click();
  await expect(page).toHaveURL(/\/apply\/requirements$/);

  await field(page, 'relevantQualification').selectOption('Bachelor');
  await field(page, 'academics.0.institute').fill('Example University');
  await field(page, 'academics.0.obtained').fill('3.45');
  await field(page, 'academics.0.total').fill('4.00');
  await expect(page.getByText('Your selected technical post(s) require: B1 or B2.')).toBeVisible();
  await page.getByRole('radio', { name: 'B2', exact: true }).check();
  await field(page, 'technical.trainingInstitute').fill('Example Training Institute');
  await attachPdf(page, 'technical.certificate', 'training.pdf');
  await field(page, 'techExperience.orgs.0.name').fill('Maintenance Organisation');
  await attachPdf(page, 'techExperience.orgs.0.certificate', 'organisation.pdf');
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByText('+ Add another certificate', { exact: true }).click();
  await (await chooserPromise).setFiles({
    name: 'additional.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
  });
  await expect(page.getByText(/additional\.pdf ·/)).toBeVisible();
  await expect(page.getByText(/organisation\.pdf ·/)).toBeVisible();
  await expect(page.getByText('No file chosen')).toHaveCount(0);
  await expect(page.getByText(/additional\.pdf ·/).locator('..').getByRole('link', { name: 'View' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete organisation.pdf' }).click();
  await expect(page.getByText('File removed. Save to keep your changes.')).toBeVisible();
  await expect(page.getByText(/organisation\.pdf ·/)).toHaveCount(0);
  await page.getByRole('radio', { name: 'Word — Trained' }).check();
  await expect.poll(() => localKeys(page)).toEqual(expect.arrayContaining([
    expect.stringMatching(/:technical\.certificate$/),
  ]));
  await expect.poll(() => localKeys(page)).toEqual(expect.arrayContaining([expect.stringMatching(/^basip:draft:/)]));
  await page.reload();
  await expect(page).toHaveURL(/\/apply\/requirements$/);
  await expect(field(page, 'technical.trainingInstitute')).toHaveValue('Example Training Institute');
  await expect(page.getByText(/training\.pdf ·/)).toBeVisible();
  await expect(page.getByText(/additional\.pdf ·/)).toBeVisible();
  await expect(page.getByText(/organisation\.pdf ·/)).toHaveCount(0);
  await continueButton(page).click();
  await expect(page).toHaveURL(/\/apply\/documents$/);
  await expect(page.getByRole('button', { name: 'Choose file: Experience certificate(s) (optional)' })).toBeVisible();
  await continueButton(page).click();
  await expect(page).toHaveURL(/\/apply\/review$/);
  await expect(page.getByText('No supporting documents attached.')).toBeVisible();

  let submitted: DraftValues | undefined;
  await page.route('**/api/application/submit', (route) => {
    submitted = route.request().postDataJSON().values;
    return route.fulfill({ status: 201, json: { voucher: { voucherNo: 'TEST-2026-000001' } } });
  });
  await page.route('**/voucher*', (route) => route.fulfill({
    contentType: 'text/html', body: '<h2>Application submitted</h2>',
  }));
  await page.getByRole('button', { name: 'Check My Eligibility' }).click();
  await expect(page.getByRole('heading', { name: 'You are eligible — proceed to submit' })).toBeVisible();
  await page.getByLabel(/I have read and agree/).check();
  await page.getByRole('button', { name: 'Submit Application' }).click();
  await expect(page).toHaveURL(/\/voucher$/);
  expect(submitted).toMatchObject({
    declarationAccepted: true, testCenter: 'lahore',
    academics: [{ obtained: 3.45, total: 4 }],
    postLicenceStreams: { 'tech-asst-oproom': ['B1', 'B2'] },
    technical: { qualification: 'B2', trainingInstitute: 'Example Training Institute' },
  });
  expect(submitted?.documents?.experience).toBeUndefined();
});

test('offline Save & Continue changes pages and syncs the queued draft on reconnect', async ({ page, context, email }) => {
  expect(email).toBeTruthy();
  const values = applicationFixture('driver');
  delete values.testCenter;
  let savedCentre: string | undefined;
  await page.route('**/api/application', (route) => route.fulfill({ json: draftView(values) }));
  await page.route('**/api/application/draft', (route) => {
    const { values } = route.request().postDataJSON();
    savedCentre = values.testCenter;
    return route.fulfill({ json: draftView(values, 2) });
  });
  await page.goto('/apply');
  await expect(page).toHaveURL(/\/apply\/posts$/);
  await expect(continueButton(page)).toBeEnabled();
  await context.setOffline(true);
  try {
    await field(page, 'testCenter').selectOption('lahore');
    await continueButton(page).click();
    await expect(page).toHaveURL(/\/apply\/requirements$/);
    await expect(page.getByText('Saved on this device. It will be saved to the server when you are back online.')).toBeVisible();
    expect(savedCentre).toBeUndefined();
  } finally {
    await context.setOffline(false);
  }
  await expect.poll(() => savedCentre).toBe('lahore');
  await expect(page.getByText(/^Saved at /)).toBeVisible();
});

test('review links return to an incomplete field and focus it', async ({ page, email }) => {
  expect(email).toBeTruthy();
  const values = applicationFixture('driver');
  await page.route('**/api/application', (route) => route.fulfill({ json: draftView(values) }));
  await page.goto('/apply/review');
  await expect(page.getByRole('link', { name: 'Edit Personal Information' })).toBeVisible();
  await page.getByRole('link', { name: 'Edit Personal Information' }).click();
  await field(page, 'personal.mobile').fill('');
  await page.goBack();
  await expect(page).toHaveURL(/\/apply\/review$/);
  await page.getByRole('button', { name: 'Check My Eligibility' }).click();
  await page.getByRole('link', { name: 'Mobile number', exact: true }).click();
  await expect(page).toHaveURL(/\/apply\/personal$/);
  await expect(field(page, 'personal.mobile')).toBeFocused();
});

test('each of the five pages uses the sample styles at 375px and 1280px', async ({ page, context, email }, testInfo) => {
  expect(email).toBeTruthy();
  const sample = (await readFile('context/reference/BASIP_Online_Application_Form_SAMPLE_v10.html', 'utf8'))
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  const reference = await context.newPage();
  await reference.setContent(sample);
  const style = (browserPage: Page, selector: string, properties: string[]) =>
    browserPage.locator(selector).first().evaluate((element, keys) => {
      const resolved = getComputedStyle(element);
      return keys.map((key) => resolved.getPropertyValue(key));
    }, properties);
  const values = applicationFixture('tech');
  await page.route('**/api/application', (route) => route.fulfill({ json: draftView(values) }));
  for (const width of [375, 1280]) {
    await reference.setViewportSize({ width, height: 960 });
    await page.setViewportSize({ width, height: 960 });
    const cardStyles = await style(reference, '.card', ['border-radius', 'padding-top', 'box-shadow']);
    const headingStyles = await style(reference, '.card h2', ['font-size', 'border-bottom-width']);
    const buttonStyles = await style(reference, '.btn-navy', ['border-radius', 'font-size']);
    for (const [index, step] of ['personal', 'posts', 'requirements', 'documents', 'review'].entries()) {
      await page.goto('/apply/' + step);
      await expect(page.locator('#appForm .step')).toHaveText(String(index + 1));
      const button = step === 'review' ? page.getByRole('button', { name: 'Check My Eligibility' }) : continueButton(page);
      await expect(button).toBeEnabled();
      expect(await style(page, '#appForm .card', ['border-radius', 'padding-top', 'box-shadow'])).toEqual(cardStyles);
      expect(await style(page, '#appForm .card h2', ['font-size', 'border-bottom-width'])).toEqual(headingStyles);
      expect(await button.evaluate((element) => {
        const resolved = getComputedStyle(element);
        return [resolved.borderRadius, resolved.fontSize];
      })).toEqual(buttonStyles);
      const box = await page.locator('#appForm .card').boundingBox();
      expect(box!.width).toBeLessThanOrEqual(width === 375 ? 351 : 736);
      await page.screenshot({ path: testInfo.outputPath(step + '-' + width + '.png'), animations: 'disabled' });
    }
  }
  await reference.close();
});


test('technical qualification radios clear conditional draft evidence', async ({ page, email }) => {
  expect(email).toBeTruthy();
  const values = applicationFixture();
  values.technical = { ...technicalFixture('Others'), speciality: 'Avionics' };
  await page.route('**/api/application', (route) => route.fulfill({ json: draftView(values) }));
  let saved: DraftValues | undefined;
  await page.route('**/api/application/draft', (route) => {
    saved = route.request().postDataJSON().values;
    return route.fulfill({ json: draftView(saved!, 2) });
  });
  await page.goto('/apply/requirements');
  const qualification = page.getByRole('radiogroup', { name: 'Technical Qualification' });
  await expect(qualification.getByRole('radio')).toHaveCount(5);
  expect(await qualification.getByRole('radio').evaluateAll((radios) => radios.map((radio) => radio.getAttribute('value'))))
    .toEqual(['B1', 'B2', 'Equivalent/Military', 'Others', 'None']);
  await expect(page.getByText('Your selected technical post(s) require: B1.')).toBeVisible();
  const speciality = page.getByPlaceholder('e.g. Airframe / Avionics speciality');
  await expect(speciality).toHaveValue('Avionics');
  await qualification.getByRole('radio', { name: 'B1', exact: true }).check();
  await expect(speciality).toBeHidden();
  await qualification.getByRole('radio', { name: 'Equivalent/Military', exact: true }).check();
  await expect(speciality).toHaveValue('');
  await qualification.getByRole('radio', { name: 'None', exact: true }).check();
  await expect(page.getByText('Technical qualification certificate', { exact: false })).toHaveCount(0);
  await saveButton(page).click();
  await expect.poll(() => saved?.technical).toEqual({ qualification: 'None', trainingInstitute: 'Demo Institute' });
});

test('the styleguide preview shows the technical qualification radios in the sample layout', async ({ page, email }) => {
  test.skip(!publicEnv.NEXT_PUBLIC_ENABLE_STYLEGUIDE, 'Requires the styleguide to be enabled.');
  expect(email).toBeTruthy();
  await page.goto('/styleguide');
  await page.locator('.post-chk[value="tech-asst-oproom"]').check();
  await page.getByRole('group', { name: /Licence streams for Technical Assistant \(Operation Room\)/ }).getByRole('checkbox', { name: 'B2', exact: true }).check();
  await expect(page.getByText('Your selected technical post(s) require: B2.')).toBeVisible();
  await expect(page.locator('#techQualRadios input')).toHaveCount(5);
  await page.getByRole('radio', { name: 'Equivalent/Military', exact: true }).check();
  await expect(page.getByPlaceholder('e.g. Airframe / Avionics speciality')).toBeVisible();
  await page.getByRole('radio', { name: 'None', exact: true }).check();
  await expect(page.locator('#docTechQual')).toBeHidden();
});
