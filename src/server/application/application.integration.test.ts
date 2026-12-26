import { randomInt, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, expect, it, vi } from 'vitest';
import { requireDatabaseUrl } from '@/lib/env';
import { applicationFixture, config as formConfig, fileRef, technicalFixture } from '@/features/application/__tests__/fixtures';
import { submittedPatch } from '@/features/application/local-backup/editable';
import type { DraftValues } from '@/features/application/schema/draft';
import { createDatabase, type Transaction } from '../db/connection';
import { applications, applicationDocuments, applicationEdits, pendingAssetDeletions, users } from '../db/schema';
import { RouteError } from '../auth/errors';
import { type AssetStorage } from '../storage/r2';
import { splitDocuments, withDocuments } from './documents';
import { applicationWriteSchema } from './request';
import { createApplicationService } from './service';

vi.mock('server-only', () => ({}));

const dbConnection = createDatabase(requireDatabaseUrl('DATABASE_URL_TEST'));
afterAll(async () => { await dbConnection.pool.end(); });

const config = { ...formConfig, closingDate: '2026-12-31' };
const settings = {
  prefix: 'TEST-', bank: {
    bankName: 'DEMO Bank', accountTitle: 'Test', accountNumber: '0000', iban: 'DEMO',
    branch: 'Demo branch', branchCode: '0000',
  },
};

const rollback = Symbol('rollback database fixture');
async function isolated(check: (tx: Transaction) => Promise<void>) {
  try {
    await dbConnection.db.transaction(async (tx) => {
      await check(tx);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

async function createUser(tx: Transaction) {
  const [user] = await tx.insert(users).values({
    email: `app-test-${randomUUID()}@example.invalid`, cnic: '35202' + randomInt(10_000_000, 100_000_000), fullName: 'Example Candidate', mobile: '03001234567', passwordHash: 'fixture',
  }).returning();
  return user.id;
}

function fixture(userId: string, scenario: Parameters<typeof applicationFixture>[0] = 'driver') {
  const values = applicationFixture(scenario);
  if (values.personal) values.personal.cnic = '99999' + randomInt(10000000, 99999999);
  const { data, documents } = splitDocuments(values);
  return withDocuments(data, documents.map((document) => ({
    ...document, file: { ...document.file, key: `basip/${userId}/${randomUUID()}` },
  }))) as DraftValues;
}

function fakeStorage() {
  return {
    verifyObject: vi.fn<AssetStorage['verifyObject']>(async (key, userId, path) => {
      if (!key.startsWith(`basip/${userId}/`)) {
        throw new RouteError(422, 'INVALID_FILE', 'Invalid upload', undefined, { fields: [{ path, message: 'Invalid upload' }] });
      }
      return { key, contentType: path === 'documents.bundle' ? 'application/pdf' : 'image/jpeg', bytes: 1040 };
    }),
    signedUrl: vi.fn<AssetStorage['signedUrl']>(async () => 'https://example.invalid/development-signed-view'),
    deleteObject: vi.fn<AssetStorage['deleteObject']>(async () => {}),
    createUploadUrl: vi.fn<AssetStorage['createUploadUrl']>(async ({ userId, fieldPath }) => ({
      key: 'basip/' + userId + '/' + fieldPath.replaceAll('.', '-') + '-fixture',
      headers: { 'Content-Type': 'image/jpeg' }, uploadUrl: 'https://example.invalid/upload',
    })),
  };
}

it('keeps a saved photo until the replacement succeeds and retries failed object deletion', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const storage = fakeStorage();
    const service = createApplicationService(tx, storage, config, () => settings);
    const oldPhoto = { ...fileRef('old'), key: `basip/${owner}/old-photo` };
    const newPhoto = { ...fileRef('new'), key: `basip/${owner}/new-photo` };

    await service.saveDraft(owner, { version: null, values: { personal: { photo: oldPhoto } } });
    await expect(service.saveDraft(owner, { version: null, values: { personal: { photo: newPhoto } } }))
      .rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    expect(storage.deleteObject).not.toHaveBeenCalled();

    storage.deleteObject.mockRejectedValueOnce(new Error('Temporary storage failure'));
    const saved = await service.saveDraft(owner, { version: 1, values: { personal: { photo: newPhoto } } });
    expect(saved.documents.map(({ file }) => file.key)).toEqual([newPhoto.key]);
    expect(storage.deleteObject).toHaveBeenCalledWith(oldPhoto.key);
    const queued = () => tx.select().from(pendingAssetDeletions).where(eq(pendingAssetDeletions.userId, owner));
    expect(await queued()).toMatchObject([{ storageKey: oldPhoto.key }]);

    await service.retryAssetDeletions(owner);
    expect(await queued()).toEqual([]);
    expect(storage.deleteObject).toHaveBeenCalledTimes(2);
  });
});

it('creates and versions a draft, restricts ownership, rejects unknown fields and returns the current version', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const stranger = await createUser(tx);
    const storage = fakeStorage();
    const service = createApplicationService(tx, storage, config, () => settings);
    const values = fixture(owner);
    const first = await service.saveDraft(owner, { version: null, values });
    expect(first.application?.version).toBe(1);
    expect(storage.verifyObject).toHaveBeenCalled();
    expect(first.documents[0]?.file).toMatchObject({ viewUrl: 'https://example.invalid/development-signed-view', bytes: 1040 });
    const [stored] = await tx.select().from(applications).where(eq(applications.userId, owner));
    expect(stored.data.personal).not.toHaveProperty('photo');

    const verified = storage.verifyObject.mock.calls.length;
    const updated = await service.saveDraft(owner, { version: 1, values: first.application!.data });
    expect(updated.application?.version).toBe(2);
    expect(storage.verifyObject).toHaveBeenCalledTimes(verified);

    await expect(service.saveDraft(owner, { version: 1, values })).rejects.toMatchObject({
      status: 409, code: 'VERSION_CONFLICT', details: { current: { application: { version: 2 } } },
    });
    expect((await service.getMine(stranger)).application).toBeNull();
    await expect(service.updateSubmitted(stranger, { values })).rejects.toMatchObject({ code: 'NOT_SUBMITTED' });
    expect(applicationWriteSchema.safeParse({ values, userId: owner }).success).toBe(false);
    await expect(service.saveDraft(owner, { version: 2, values: { extra: 1 } })).rejects.toMatchObject({ status: 422 });
  });
});

it('rejects invalid eligibility and files, trusts server fees, issues one voucher and locks submitted fields', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const stranger = await createUser(tx);
    const storage = fakeStorage();
    const service = createApplicationService(tx, storage, config, () => settings);
    const values = fixture(owner, 'tech-driver');
    await expect(service.submit(owner, { values: { ...values, relevantQualification: 'Primary' } }))
      .rejects.toMatchObject({ status: 422 });

    const photo = values.personal!.photo!;
    await expect(service.saveDraft(owner, { version: null, values: {
      ...values, personal: { ...values.personal, photo: { ...photo, key: `basip/${stranger}/other-file` } },
    } })).rejects.toMatchObject({ status: 422 });

    const voucher = await service.submit(owner, { values: { ...values, feeTotal: 1, feePerPost: 1 } });
    expect(voucher).toMatchObject({ amount: 3000, status: 'pending', feePerPost: config.feePerPost, dueDate: '2026-12-31' });
    expect(voucher.voucherNo).toMatch(/^TEST-2026-\d{6,}$/);
    await expect(service.submit(owner, { values })).rejects.toMatchObject({ status: 409, code: 'ALREADY_SUBMITTED' });
    await expect(service.saveDraft(owner, { version: 2, values })).rejects.toMatchObject({ status: 409, code: 'SUBMITTED' });

    const read = await service.getMine(owner);
    const edited = await service.updateSubmitted(owner, { version: read.application!.version,
      values: { personal: { mobile: '03021234567' } } });
    expect(edited.application?.data.personal).toMatchObject({ mobile: '03021234567' });
    const [audit] = await tx.select().from(applicationEdits).where(eq(applicationEdits.applicationId, voucher.applicationId));
    expect(audit).toMatchObject({
      changedPaths: ['personal.mobile'], before: { 'personal.mobile': '03001234567' }, after: { 'personal.mobile': '03021234567' },
    });
    for (const patch of [
      { personal: { photo: { ...photo, key: `basip/${owner}/another-file` } } },
      { posts: ['driver', 'tech-supt'] },
    ]) await expect(service.updateSubmitted(owner, { values: patch })).rejects.toMatchObject({ status: 403, code: 'LOCKED_FIELD' });

    expect((await service.updateSubmitted(owner, { values: edited.application!.data })).application?.version)
      .toBe(edited.application?.version);
    const card = edited.application!.data as DraftValues;
    const originalAcademic = card.academics![0];
    card.academics!.push({ level: 'Matric', institute: 'Additional institute', obtained: 850, total: 1100 });
    card.technical!.trainingInstitute = 'Updated institute';
    await expect(service.updateSubmitted(owner, { values: { technical: card.technical } }))
      .rejects.toMatchObject({ status: 403, code: 'LOCKED_FIELD' });
    const updatedCard = await service.updateSubmitted(owner, {
      version: edited.application!.version, values: submittedPatch(card),
    });
    expect(updatedCard.application?.data.academics).toEqual([
      originalAcademic, { level: 'Matric', institute: 'Additional institute', obtained: 850, total: 1100 },
    ]);
    expect(updatedCard.application?.data.technical).toMatchObject({ qualification: 'B1', trainingInstitute: 'Demo Institute' });
    await expect(tx.transaction((nested) => nested.update(applications).set({ cnic: '9999999999999' })
      .where(eq(applications.id, voucher.applicationId)))).rejects.toThrow();

    const [account] = await tx.select({ cnic: users.cnic }).from(users).where(eq(users.id, owner));
    const submitted = (await service.getMine(owner)).application;
    expect(submitted?.cnic).toBe(account.cnic);
    expect(submitted?.data.personal).toMatchObject({ cnic: account.cnic });
    const patched = await service.updateSubmitted(owner, { values: { personal: { cnic: 'different', mobile: '03021234569' } } });
    expect(patched.application?.cnic).toBe(account.cnic);
    expect(patched.application?.data.personal).toMatchObject({ cnic: account.cnic, mobile: '03021234569' });
    const draft = await service.saveDraft(stranger, { version: null, values: { personal: { cnic: account.cnic } } });
    const [secondAccount] = await tx.select({ cnic: users.cnic }).from(users).where(eq(users.id, stranger));
    expect(draft.application?.cnic).toBe(secondAccount.cnic);
    expect(draft.application?.data.personal).toMatchObject({ cnic: secondAccount.cnic });
    await expect(service.issueUpload(owner, { fieldPath: 'personal.photo', originalFilename: 'photo.jpg',
      contentType: 'image/jpeg', bytes: 500 })).rejects.toMatchObject({ status: 403, code: 'LOCKED_FIELD' });
  });
});

it('removes inactive documents after saving the draft and signs only allowed uploads', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const storage = fakeStorage();
    const service = createApplicationService(tx, storage, config, () => settings);
    const values = fixture(owner);
    const first = await service.saveDraft(owner, { version: null, values });
    const licenceId = values.driving!.front!.key;
    const previousFirst = first.documents.find(({ file }) => file.key === licenceId);
    expect(previousFirst?.fieldPath).toBe('driving.front');
    const updated = await service.saveDraft(owner, {
      version: 1, values: { ...values, posts: ['udc'], relevantQualification: 'Bachelor' },
    });
    expect(updated.application?.data).not.toHaveProperty('driving');
    expect(storage.deleteObject).toHaveBeenCalledWith(licenceId);
    const documents = await tx.select().from(applicationDocuments)
      .where(eq(applicationDocuments.applicationId, updated.application!.id));
    expect(documents.some(({ fieldPath }) => fieldPath.startsWith('driving.'))).toBe(false);

    await expect(service.issueUpload(owner, { fieldPath: 'personal.unknown', originalFilename: 'pic.jpg',
      contentType: 'image/jpeg', bytes: 800 })).rejects.toMatchObject({ status: 422 });
    await expect(service.issueUpload(owner, { fieldPath: 'receipt', originalFilename: 'receipt.pdf',
      contentType: 'application/pdf', bytes: 800 })).rejects.toMatchObject({ status: 409 });

    const image = await service.issueUpload(owner, { fieldPath: 'personal.photo', originalFilename: 'photo.jpeg',
      contentType: 'image/jpeg', bytes: 800 });
    expect(image.key).toContain('basip/' + owner + '/personal-photo-');
    expect(image.headers).toEqual({ 'Content-Type': 'image/jpeg' });
  });
});

it('extracts the submitted test centre and lets the candidate change it and the postal location after submission', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const service = createApplicationService(tx, fakeStorage(), config, () => settings);
    const values = fixture(owner);
    await service.submit(owner, { values });
    const original = (await service.getMine(owner)).application;
    expect(original).toMatchObject({
      testCentre: values.testCenter,
      province: values.personal?.address?.province,
      district: values.personal?.address?.district,
    });
    // The test centre stays editable after submission (client change, 7 Dec 2026).
    const moved = await service.updateSubmitted(owner, { values: { testCenter: 'karachi' } });
    expect(moved.application).toMatchObject({ testCentre: 'karachi' });
    const updated = await service.updateSubmitted(owner, {
      values: { personal: { address: { district: 'Other', districtOther: 'New district' } } },
    });
    expect(updated.application).toMatchObject({ testCentre: 'karachi', district: 'New district' });
  });
});


it('rejects invalid or incomplete technical choices with 422 on save and submit', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const service = createApplicationService(tx, fakeStorage(), config, () => settings);
    const values = fixture(owner, 'tech');
    for (const [technical, path] of [
      [{ qualification: ['B1'] }, 'qualification'],
      [{ qualification: 'Equivalent' }, 'qualification'],
      [{ qualification: 'ATC' }, 'qualification'],
      [{ qualification: 'B1' }, 'certificate'],
      [{ ...values.technical, qualification: 'Equivalent/Military' }, 'speciality'],
    ] as const) {
      const input = { values: { ...values, technical } };
      const error = { status: 422, details: { fields: expect.arrayContaining([
        expect.objectContaining({ path: 'technical.' + path }),
      ]) } };
      if (path === 'certificate') await expect(service.saveDraft(owner, input)).resolves.toBeDefined();
      else await expect(service.saveDraft(owner, input)).rejects.toMatchObject(error);
      await expect(service.submit(owner, input)).rejects.toMatchObject(error);
    }
    await expect(service.submit(owner, { values: { ...values, technical: { qualification: 'B2', certificate: values.technical?.certificate } } }))
      .rejects.toMatchObject({ status: 422, details: { fields: [expect.objectContaining({ path: 'technical.qualification' })] } });
    await service.submit(owner, { values: { ...values, technical: { qualification: 'None' } } });
    expect((await service.getMine(owner)).documents.map(({ fieldPath }) => fieldPath)).not.toContain('technical.certificate');
  });
});

it('recovers the first draft certificate and deletes it on a later None save', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const storage = fakeStorage();
    const service = createApplicationService(tx, storage, config, () => settings);
    const values = fixture(owner, 'tech');
    const saved = await service.saveDraft(owner, { values });
    const id = saved.application!.id;
    const [row] = await tx.select().from(applications).where(eq(applications.id, id));
    await tx.update(applications).set({ data: {
      ...row.data, technical: { licences: [{ category: 'B1', institute: 'First Institute' }, { category: 'B2', institute: 'Second Institute' }] },
    } }).where(eq(applications.id, id));
    await tx.update(applicationDocuments).set({ fieldPath: 'technical.licences.0.certificate' })
      .where(eq(applicationDocuments.storageKey, values.technical!.certificate!.key));
    const recovered = await service.getMine(owner);
    expect(recovered.application?.data.technical).toMatchObject({
      trainingInstitute: 'First Institute', certificate: expect.objectContaining({
        key: values.technical!.certificate!.key,
      }),
    });
    const recoveredData = recovered.application!.data;
    const updated = await service.saveDraft(owner, { values: recoveredData });
    expect(updated.documents).toContainEqual(expect.objectContaining({ fieldPath: 'technical.certificate' }));
    const cleared = await service.saveDraft(owner, { values: {
      ...recoveredData, technical: { ...recoveredData.technical as object, qualification: 'None', speciality: 'Old speciality' },
    } });
    expect(cleared.application?.data.technical).toEqual({ qualification: 'None', trainingInstitute: 'First Institute' });
    expect(cleared.documents.map(({ fieldPath }) => fieldPath)).not.toContain('technical.certificate');
    expect(storage.deleteObject).toHaveBeenCalledWith(values.technical!.certificate!.key);
  });
});

it('keeps submitted legacy data unchanged through editable updates', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const service = createApplicationService(tx, fakeStorage(), config, () => settings);
    const voucher = await service.submit(owner, { values: fixture(owner, 'tech') });
    const id = voucher.applicationId;
    const [row] = await tx.select().from(applications).where(eq(applications.id, id));
    const legacy = { none: false, licences: [{ category: 'Equivalent', institute: 'Legacy', speciality: 'Airframe', supervisor: '', from: null }] };
    await tx.update(applications).set({ data: { ...row.data, technical: legacy } }).where(eq(applications.id, id));
    const view = await service.getMine(owner);
    expect(view.application?.data.technical).toMatchObject(legacy);
    await expect(service.updateSubmitted(owner, { values: { technical: technicalFixture('B1') } })).rejects.toMatchObject({ status: 403 });
    await service.updateSubmitted(owner, { values: { personal: { address: { tehsil: 'Model Town' } } } });
    const [updated] = await tx.select().from(applications).where(eq(applications.id, id));
    expect(updated.data.technical).toEqual(legacy);
  });
});

it('fills missing contacts on save and submit, and persists appended and deleted draft documents', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const [account] = await tx.select({ email: users.email }).from(users).where(eq(users.id, owner));
    const storage = fakeStorage();
    const service = createApplicationService(tx, storage, config, () => settings);
    const full = fixture(owner);
    const values = { ...full, personal: { ...full.personal, mobile: ' ', email: '' } };
    const experience = ['first', 'second', 'third'].map((name) => ({
      ...fileRef(name), key: 'basip/' + owner + '/' + name,
    }));
    const first = await service.saveDraft(owner, { values: { ...values, documents: { experience: experience.slice(0, 2) } } });
    expect(first.application?.data.personal).toMatchObject({ mobile: '03001234567', email: account.email });
    const saved = await service.saveDraft(owner, { values: { ...values, documents: { experience: experience.slice(1) } } });
    expect(saved.documents.filter(({ fieldPath }) => fieldPath === 'documents.experience')
      .sort((a, b) => a.position - b.position).map(({ file }) => file.key)).toEqual(experience.slice(1).map(({ key }) => key));
    expect(storage.deleteObject).toHaveBeenCalledWith(experience[0].key);
    expect(storage.deleteObject).not.toHaveBeenCalledWith(experience[1].key);
    await service.submit(owner, { values: { ...values, personal: { ...values.personal, mobile: '03101234567' } } });
    const [stored] = await tx.select({ data: applications.data }).from(applications).where(eq(applications.userId, owner));
    expect(stored.data.personal).toMatchObject({ mobile: '03101234567', email: account.email });
    expect((await tx.select().from(users).where(eq(users.id, owner)))[0].mobile).toBe('03001234567');
  });
});
