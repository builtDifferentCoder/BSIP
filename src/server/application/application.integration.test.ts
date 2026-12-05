import { randomInt, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, expect, it, vi } from 'vitest';
import { requireDatabaseUrl } from '@/lib/env';
import { applicationFixture, config, fileRef, licenceFixture } from '@/features/application/__tests__/fixtures';
import { submittedPatch } from '@/features/application/local-backup/editable';
import type { DraftValues } from '@/features/application/schema/draft';
import { createDatabase, type Transaction } from '../db/connection';
import { applications, applicationDocuments, applicationEdits, pendingAssetDeletions, users } from '../db/schema';
import { RouteError } from '../auth/errors';
import { signUpload, type AssetStorage } from '../cloudinary';
import { splitDocuments, withDocuments } from './documents';
import { applicationWriteSchema } from './request';
import { createApplicationService } from './service';

vi.mock('server-only', () => ({}));

const dbConnection = createDatabase(requireDatabaseUrl('DATABASE_URL_TEST'));
afterAll(async () => { await dbConnection.pool.end(); });

const settings = {
  prefix: 'TEST-', validDays: 14, bank: {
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
    email: `app-test-${randomUUID()}@example.invalid`, cnic: '35202' + randomInt(10_000_000, 100_000_000), fullName: 'Example Candidate', passwordHash: 'fixture',
  }).returning();
  return user.id;
}

function fixture(userId: string, scenario: Parameters<typeof applicationFixture>[0] = 'driver') {
  const values = applicationFixture(scenario);
  if (values.personal) values.personal.cnic = '99999' + randomInt(10000000, 99999999);
  const { data, documents } = splitDocuments(values);
  return withDocuments(data, documents.map((document) => ({
    ...document, file: { ...document.file, publicId: `basip/${userId}/${randomUUID()}` },
  }))) as DraftValues;
}

function fakeStorage() {
  return {
    verifyAsset: vi.fn<AssetStorage['verifyAsset']>(async (publicId, userId, path, file) => {
      if (!publicId.startsWith(`basip/${userId}/`)) {
        throw new RouteError(422, 'INVALID_FILE', 'Invalid upload', undefined, { fields: [{ path, message: 'Invalid upload' }] });
      }
      return { ...file, secureUrl: 'https://example.invalid/provider-reference', bytes: 1040 };
    }),
    signedUrl: vi.fn<AssetStorage['signedUrl']>(() => 'https://example.invalid/development-signed-view'),
    deleteAsset: vi.fn<AssetStorage['deleteAsset']>(async () => {}),
    signUpload: vi.fn<AssetStorage['signUpload']>(signUpload),
  };
}

it('keeps a saved photo until the replacement succeeds and retries failed Cloudinary deletion', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const storage = fakeStorage();
    const service = createApplicationService(tx, storage, config, () => settings);
    const oldPhoto = { ...fileRef('old'), publicId: `basip/${owner}/old-photo` };
    const newPhoto = { ...fileRef('new'), publicId: `basip/${owner}/new-photo` };

    await service.saveDraft(owner, { version: null, values: { personal: { photo: oldPhoto } } });
    await expect(service.saveDraft(owner, { version: null, values: { personal: { photo: newPhoto } } }))
      .rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    expect(storage.deleteAsset).not.toHaveBeenCalled();

    storage.deleteAsset.mockRejectedValueOnce(new Error('Temporary storage failure'));
    const saved = await service.saveDraft(owner, { version: 1, values: { personal: { photo: newPhoto } } });
    expect(saved.documents.map(({ file }) => file.publicId)).toEqual([newPhoto.publicId]);
    expect(storage.deleteAsset).toHaveBeenCalledWith(expect.objectContaining({
      publicId: oldPhoto.publicId, resourceType: 'image', deliveryType: 'authenticated',
    }));
    const queued = () => tx.select().from(pendingAssetDeletions).where(eq(pendingAssetDeletions.userId, owner));
    expect(await queued()).toMatchObject([{ publicId: oldPhoto.publicId }]);

    await service.retryAssetDeletions(owner);
    expect(await queued()).toEqual([]);
    expect(storage.deleteAsset).toHaveBeenCalledTimes(2);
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
    expect(storage.verifyAsset).toHaveBeenCalled();
    expect(first.documents[0]?.file).toMatchObject({ secureUrl: 'https://example.invalid/development-signed-view', bytes: 1040 });
    const [stored] = await tx.select().from(applications).where(eq(applications.userId, owner));
    expect(stored.data.personal).not.toHaveProperty('photo');

    const verified = storage.verifyAsset.mock.calls.length;
    const updated = await service.saveDraft(owner, { version: 1, values: first.application!.data });
    expect(updated.application?.version).toBe(2);
    expect(storage.verifyAsset).toHaveBeenCalledTimes(verified);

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
    await expect(service.saveDraft(owner, { version: null, values: {
      ...values, technical: { licences: values.technical?.licences, none: true },
    } })).rejects.toMatchObject({ status: 422, details: { fields: expect.arrayContaining([
      expect.objectContaining({ path: 'technical.none' }),
    ]) } });

    const photo = values.personal!.photo!;
    await expect(service.saveDraft(owner, { version: null, values: {
      ...values, personal: { ...values.personal, photo: { ...photo, publicId: `basip/${stranger}/other-file` } },
    } })).rejects.toMatchObject({ status: 422 });

    const voucher = await service.submit(owner, { values: { ...values, feeTotal: 1, feePerPost: 1 } });
    expect(voucher).toMatchObject({ amount: 3000, status: 'pending', feePerPost: config.feePerPost, dueDate: '2026-05-15' });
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
      { personal: { photo: { ...photo, publicId: `basip/${owner}/another-file` } } },
      { posts: ['driver', 'tech-supt'] },
    ]) await expect(service.updateSubmitted(owner, { values: patch })).rejects.toMatchObject({ status: 403, code: 'LOCKED_FIELD' });

    expect((await service.updateSubmitted(owner, { values: edited.application!.data })).application?.version)
      .toBe(edited.application?.version);
    const card = edited.application!.data as DraftValues;
    const originalAcademic = card.academics![0];
    card.academics!.push({ level: 'Matric', institute: 'Additional institute', obtained: 850, total: 1100 });
    card.technical!.licences![0].supervisor = 'Updated supervisor';
    await expect(service.updateSubmitted(owner, { values: { technical: card.technical } }))
      .rejects.toMatchObject({ status: 403, code: 'LOCKED_FIELD' });
    const updatedCard = await service.updateSubmitted(owner, {
      version: edited.application!.version, values: submittedPatch(card),
    });
    expect(updatedCard.application?.data.academics).toEqual([
      originalAcademic, { level: 'Matric', institute: 'Additional institute', obtained: 850, total: 1100 },
    ]);
    expect(updatedCard.application?.data.technical).toMatchObject({ licences: [{ category: 'B1', supervisor: 'Demo Supervisor' }] });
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
    await expect(service.issueUpload(owner, { fieldPath: 'personal.photo', fileName: 'photo.jpg',
      fileType: 'image/jpeg', bytes: 500 })).rejects.toMatchObject({ status: 403, code: 'LOCKED_FIELD' });
  });
});

it('removes inactive documents after saving the draft and signs only allowed uploads', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const storage = fakeStorage();
    const service = createApplicationService(tx, storage, config, () => settings);
    const values = fixture(owner);
    const first = await service.saveDraft(owner, { version: null, values });
    const licenceId = values.driving!.front!.publicId;
    const previousFirst = first.documents.find(({ file }) => file.publicId === licenceId);
    expect(previousFirst?.fieldPath).toBe('driving.front');
    const updated = await service.saveDraft(owner, {
      version: 1, values: { ...values, posts: ['udc'], relevantQualification: 'Bachelor' },
    });
    expect(updated.application?.data).not.toHaveProperty('driving');
    expect(storage.deleteAsset).toHaveBeenCalledWith(expect.objectContaining({ publicId: licenceId }));
    const documents = await tx.select().from(applicationDocuments)
      .where(eq(applicationDocuments.applicationId, updated.application!.id));
    expect(documents.some(({ fieldPath }) => fieldPath.startsWith('driving.'))).toBe(false);

    await expect(service.issueUpload(owner, { fieldPath: 'personal.unknown', fileName: 'pic.jpg',
      fileType: 'image/jpeg', bytes: 800 })).rejects.toMatchObject({ status: 422 });
    await expect(service.issueUpload(owner, { fieldPath: 'receipt', fileName: 'receipt.pdf',
      fileType: 'application/pdf', bytes: 800 })).rejects.toMatchObject({ status: 409 });

    const fakeEnv = {
      CLOUDINARY_CLOUD_NAME: 'test-cloud', CLOUDINARY_API_KEY: 'fixture-key', CLOUDINARY_API_SECRET: 'fixture-secret',
      CLOUDINARY_UPLOAD_FOLDER: 'basip', NEXT_PUBLIC_IMAGE_MAX_PX_PHOTO: '800',
    };
    for (const [key, value] of Object.entries(fakeEnv)) vi.stubEnv(key, value);
    try {
      const image = await service.issueUpload(owner, { fieldPath: 'personal.photo', fileName: 'photo.jpeg',
        fileType: 'image/jpeg', bytes: 800 });
      const pdf = await service.issueUpload(owner, { fieldPath: 'documents.experience', fileName: 'grade.pdf',
        fileType: 'application/pdf', bytes: 800 });
      expect(image).toMatchObject({ transformation: 'c_limit,w_800,h_800,q_auto:good',
        type: 'authenticated', uploadParams: { type: 'authenticated', overwrite: false } });
      expect(image.publicId).toContain(`basip/${owner}/personal-photo-`);
      expect(pdf.transformation).toBeUndefined();
      expect(pdf.uploadParams).not.toHaveProperty('transformation');
    } finally { vi.unstubAllEnvs(); }
  });
});

it('extracts the submitted test centre and refreshes the postal location on edit', async () => {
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
    await expect(service.updateSubmitted(owner, { values: { testCenter: 'Karachi' } }))
      .rejects.toMatchObject({ code: 'LOCKED_FIELD' });
    const updated = await service.updateSubmitted(owner, {
      values: { personal: { address: { district: 'Other', districtOther: 'New district' } } },
    });
    expect(updated.application).toMatchObject({ testCentre: values.testCenter, district: 'New district' });
  });
});


it('preserves migrated historical training fields when an applicant updates their address', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const service = createApplicationService(tx, fakeStorage(), config, () => settings);
    const voucher = await service.submit(owner, { values: fixture(owner, 'tech-driver') });
    const [row] = await tx.select().from(applications).where(eq(applications.id, voucher.applicationId));
    const original = row.data as DraftValues;
    const licence = { ...original.technical!.licences![0], supervisor: '', from: null, to: null };
    await tx.update(applications).set({ data: {
      ...row.data, legacy: true, technical: { ...original.technical, licences: [licence] },
    } }).where(eq(applications.id, row.id));
    const view = await service.getMine(owner);
    expect(view.application?.data).not.toHaveProperty('legacy');
    expect(view.application?.data.technical).toMatchObject({ licences: [{ from: null, to: null }] });
    const updated = await service.updateSubmitted(owner, { values: { personal: { address: { tehsil: 'Model Town' } } } });
    expect(updated.application?.data.personal).toMatchObject({ address: {
      temporaryAddress: 'House 1, Model Town, Lahore, Lahore, Punjab',
    } });
    const [migrated] = await tx.select().from(applications).where(eq(applications.id, row.id));
    expect(migrated.data).toMatchObject({ legacy: true, technical: { licences: [{ supervisor: '', from: null, to: null }] } });
  });
});


it('validates each licence block before issuing a voucher and stores both certificates', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const service = createApplicationService(tx, fakeStorage(), config, () => settings);
    const values = fixture(owner, 'tech');
    values.posts = ['tech-supt', 'tech-sup-fdr', 'tech-asst-oproom'];
    const [b1] = values.technical!.licences!;
    const b2 = licenceFixture('B2');
    b2.certificate.publicId = 'basip/' + owner + '/b2-certificate';
    const attempts = [
      { technical: { licences: [b1], none: true }, path: 'technical.none' },
      { technical: { licences: [b1, b1] }, path: 'technical.licences.1.category' },
      { technical: { licences: [b1, { ...b2, supervisor: undefined }] }, path: 'technical.licences.1.supervisor' },
      { technical: { licences: [b1, { ...b2, to: '2023-12-31' }] }, path: 'technical.licences.1.to' },
      { technical: { licences: [b2] }, path: 'technical.licences.1.institute' },
      { technical: { licences: [b1, licenceFixture('ATC')] }, path: 'technical.licences.1.category' },
      ...['Equivalent', 'Others', 'None'].map((category) => ({
        technical: { licences: [{ ...b1, category }] }, path: 'technical.licences.0.category',
      })),
    ];
    for (const { technical, path } of attempts) {
      const input = { values: { ...values, technical } };
      const error = { status: 422, details: { fields: expect.arrayContaining([expect.objectContaining({ path })]) } };
      await expect(service.submit(owner, input)).rejects.toMatchObject(error);
      if (path !== 'technical.licences.1.institute') await expect(service.saveDraft(owner, input)).rejects.toMatchObject(error);
    }
    const voucher = await service.submit(owner, { values: { ...values, technical: { licences: [b1, b2] } } });
    const view = await service.getMine(owner);
    expect(voucher.posts).toEqual(values.posts);
    expect(view.documents.map(({ fieldPath }) => fieldPath)).toEqual(expect.arrayContaining([
      'technical.licences.0.certificate', 'technical.licences.1.certificate',
    ]));
  });
});

it('recovers only the applicable draft licence and removes obsolete certificates on the next save', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const storage = fakeStorage();
    const service = createApplicationService(tx, storage, config, () => settings);
    const values = fixture(owner, 'tech');
    const b1 = values.technical!.licences![0];
    const b2 = { ...licenceFixture('B2'), certificate: { ...fileRef('b2'), publicId: `basip/${owner}/b2` } };
    const saved = await service.saveDraft(owner, {
      values: { ...values, posts: ['tech-supt', 'tech-sup-fdr'], technical: { licences: [b1, b2] } },
    });
    const row = saved.application!;
    const [stored] = await tx.select().from(applications).where(eq(applications.id, row.id));
    const technical = (stored.data as DraftValues).technical!;
    const [first, second] = technical.licences!;
    await tx.update(applications).set({ data: {
      ...stored.data, posts: ['tech-sup-fdr'], technical: { none: false, licences: [
        { ...first, category: 'Equivalent', speciality: 'Airframe' }, second,
        { category: 'B1' }, { category: 'Others' }, { category: 'None' },
      ] },
    } }).where(eq(applications.id, row.id));
    const recovered = await service.getMine(owner);
    expect(recovered.application?.data.technical).toEqual({ licences: [
      expect.objectContaining({ category: 'B2', certificate: expect.objectContaining({ publicId: b2.certificate.publicId }) }),
    ] });
    expect(recovered.documents).toContainEqual(expect.objectContaining({
      fieldPath: 'technical.licences.0.certificate', file: expect.objectContaining({ publicId: b2.certificate.publicId }),
    }));
    await service.saveDraft(owner, { version: row.version, values: recovered.application!.data });
    const retired = await tx.select().from(applicationDocuments).where(eq(applicationDocuments.applicationId, row.id));
    expect(retired.map(({ cloudinaryPublicId }) => cloudinaryPublicId)).not.toContain(b1.certificate!.publicId);
    expect(storage.deleteAsset).toHaveBeenCalledWith(expect.objectContaining({ publicId: b1.certificate!.publicId }));
    expect(storage.deleteAsset).not.toHaveBeenCalledWith(expect.objectContaining({ publicId: b2.certificate.publicId }));
  });
});

it('preserves submitted legacy categories and their certificates without a pre-existing legacy marker', async () => {
  await isolated(async (tx) => {
    const owner = await createUser(tx);
    const service = createApplicationService(tx, fakeStorage(), config, () => settings);
    const voucher = await service.submit(owner, { values: fixture(owner, 'tech') });
    const id = voucher.applicationId;
    const [row] = await tx.select().from(applications).where(eq(applications.id, id));
    const [licence] = (row.data as DraftValues).technical!.licences!;
    const legacy = { none: false, licences: [{ ...licence, category: 'Equivalent', speciality: 'Airframe' }] };
    await tx.update(applications).set({ data: { ...row.data, technical: legacy } }).where(eq(applications.id, id));
    const view = await service.getMine(owner);
    expect(view.application?.data.technical).toMatchObject({ licences: [
      { category: 'Equivalent', speciality: 'Airframe', certificate: expect.objectContaining({ publicId: expect.any(String) }) },
    ] });
    await expect(service.updateSubmitted(owner, { values: { technical: { licences: [] } } })).rejects.toMatchObject({ status: 403 });
    await service.updateSubmitted(owner, { values: { personal: { address: { tehsil: 'Model Town' } } } });
    const [updated] = await tx.select().from(applications).where(eq(applications.id, id));
    expect(updated.data.technical).toEqual(legacy);
  });
});
