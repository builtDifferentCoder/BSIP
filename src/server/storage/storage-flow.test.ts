import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { expect, it, vi } from 'vitest';
import { applicationFixture, config } from '@/features/application/__tests__/fixtures';
import { applicationDocuments, users, vouchers } from '../db/schema';
import type { Database } from '../db/connection';
import { migrateTemporaryPostgres } from '../db/temporary-postgres.test-support';
import { createApplicationService } from '../application/service';
import { portalDate } from '../application/settings';
import { createVoucherService } from '../voucher/service';
import { voucherFixture } from '../voucher/__tests__/fixtures';
import type { AssetStorage } from './r2';

vi.mock('server-only', () => ({}));

it('saves trusted file metadata, cleans up replacements and preserves submission and receipt locks', async () => {
  const pg = new PGlite();
  const db = drizzle(pg);
  try {
    await migrateTemporaryPostgres(pg);
    const [{ id }] = await db.insert(users).values({
      fullName: 'Candidate', email: 'candidate@example.invalid', cnic: '1234512345671',
      mobile: '03001234567', passwordHash: 'fixture',
    }).returning();
    const storage = {
      verifyObject: vi.fn<AssetStorage['verifyObject']>(async (key, _id, field) => ({
        key, bytes: 2048, contentType: field === 'personal.photo' ? 'image/jpeg' : 'application/pdf',
      })),
      createUploadUrl: vi.fn<AssetStorage['createUploadUrl']>(),
      signedUrl: vi.fn<AssetStorage['signedUrl']>(async () => 'https://example.invalid/view'),
      deleteObject: vi.fn<AssetStorage['deleteObject']>(async () => {}),
    };
    const database = db as unknown as Database;
    const bank = { prefix: 'TEST-', bank: voucherFixture().bankSnapshot };
    const service = createApplicationService(database, storage, { ...config, closingDate: '2026-12-31' }, () => bank);
    const photo = { key: 'basip/' + id + '/personal-photo-old.jpg', originalFilename: 'old.jpg' };
    const newer = { key: 'basip/' + id + '/personal-photo-new.jpg', originalFilename: 'new.jpg' };
    const bundle = { key: 'basip/' + id + '/documents-bundle-1.pdf', originalFilename: 'bundle.pdf' };
    const presign = { fieldPath: 'receipt', originalFilename: 'receipt.pdf', contentType: 'application/pdf', bytes: 200 };
    await expect(service.issueUpload(id, presign)).rejects.toMatchObject({ status: 409 });
    await service.saveDraft(id, { values: { personal: { photo } }, version: null });
    const fixture = applicationFixture('driver');
    const values = { ...fixture, personal: { ...fixture.personal, photo: newer }, documents: { bundle } };
    await service.saveDraft(id, { values, version: 1 });
    expect(storage.deleteObject).toHaveBeenCalledExactlyOnceWith(photo.key);
    const issued = await service.submit(id, { values, version: 2 });
    expect(await db.select().from(applicationDocuments)).toEqual(expect.arrayContaining([
      expect.objectContaining({ storageKey: newer.key, contentType: 'image/jpeg', bytes: 2048 }),
      expect.objectContaining({ storageKey: bundle.key, contentType: 'application/pdf', bytes: 2048 }),
    ]));
    await expect(service.issueUpload(id, { ...presign, fieldPath: 'personal.photo', contentType: 'image/jpeg', originalFilename: 'photo.jpg' }))
      .rejects.toMatchObject({ status: 403 });
    await expect(service.updateSubmitted(id, { values: { personal: { photo } } })).rejects.toMatchObject({ status: 403 });
    expect(storage.deleteObject).toHaveBeenCalledTimes(1);
    const receiptKey = 'basip/' + id + '/receipt-fixture.pdf';
    const payments = createVoucherService(database, storage, () => issued.issuedAt);
    await expect(payments.submitReceipt(id, {
      receipt: { key: receiptKey, originalFilename: 'receipt.pdf' },
      paymentChannel: 'Bank branch', transactionRef: 'TEST-RECEIPT', paidAmount: issued.amount, paidOn: portalDate(issued.issuedAt),
    })).resolves.toEqual({ status: 'unverified' });
    expect((await db.select().from(vouchers))[0]).toMatchObject({ receiptKey, receiptContentType: 'application/pdf', receiptBytes: 2048 });
    await expect(service.issueUpload(id, presign)).rejects.toMatchObject({ status: 409 });
  } finally {
    await pg.close();
  }
}, 60_000);
