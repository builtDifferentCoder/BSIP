import { randomInt, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, expect, it, vi } from 'vitest';
import { requireDatabaseUrl } from '@/lib/env';
import { fileRef } from '@/features/application/__tests__/fixtures';
import { RouteError } from '../auth/errors';
import type { AssetStorage } from '../cloudinary';
import { createDatabase, type Transaction } from '../db/connection';
import { applications, users, vouchers } from '../db/schema';
import { voucherFixture } from './__tests__/fixtures';
import { createVoucherService } from './service';

vi.mock('server-only', () => ({}));

const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL_TEST'));
const rollback = Symbol('rollback voucher test data');
const clock = () => new Date('2026-12-03T03:00:00Z');
afterAll(async () => { await pool.end(); });

async function isolated(test: (tx: Transaction) => Promise<void>) {
  try { await db.transaction(async (tx) => { await test(tx); throw rollback; }); }
  catch (error) { if (error !== rollback) throw error; }
}

async function owner(tx: Transaction, submitted = true) {
  const cnic = '35202' + randomInt(10_000_000, 100_000_000);
  const [user] = await tx.insert(users).values({
    cnic,
    email: 'voucher-test-' + randomUUID() + '@example.invalid', fullName: 'Voucher Fixture', passwordHash: 'fixture',
  }).returning();
  if (!submitted) return user.id;
  const [application] = await tx.insert(applications).values({
    userId: user.id, status: 'submitted', fullName: 'Voucher Fixture', fatherName: 'Fixture Parent',
    cnic, submittedAt: clock(),
    data: { personal: { mobile: '03001234567' } },
  }).returning();
  const { bankSnapshot, posts, amount, feePerPost, issuedAt, dueDate } = voucherFixture();
  await tx.insert(vouchers).values({
    voucherNo: 'TEST-' + randomUUID(), applicationId: application.id, userId: user.id,
    bankSnapshot, posts, amount, feePerPost, issuedAt, dueDate,
  });
  return user.id;
}

function storage() {
  return {
    verifyAsset: vi.fn<AssetStorage['verifyAsset']>(async (publicId, userId, path, ref) => {
      if (path !== 'receipt' || !publicId.startsWith('basip/' + userId + '/receipt-')) {
        throw new RouteError(422, 'INVALID_FILE', 'Use your own receipt file.');
      }
      return { ...ref, secureUrl: 'https://example.invalid/raw/authenticated/receipt.pdf' };
    }),
    signedUrl: vi.fn<AssetStorage['signedUrl']>(() => 'https://example.invalid/temporary-access'),
  };
}

function receipt(userId: string, ref = 'REF-1234') {
  return {
    transactionRef: ref, paidAmount: 4500, paidOn: '2026-12-03', paymentChannel: 'Bank branch',
    receipt: { ...fileRef('receipt', 'pdf'), publicId: 'basip/' + userId + '/receipt-original.pdf', resourceType: 'raw' },
  };
}

it('limits voucher access to the owner and records an immutable receipt with a signed viewing link', async () => {
  await isolated(async (tx) => {
    const user = await owner(tx);
    const guest = await owner(tx, false);
    const files = storage();
    const service = createVoucherService(tx, files, clock);
    expect(await service.getMine(guest)).toBeNull();
    expect(await service.getMine(user)).toMatchObject({ view: { status: 'pending' }, receipt: null });
    await expect(service.submitReceipt(guest, receipt(user))).rejects.toMatchObject({ status: 404 });
    await expect(service.submitReceipt(user, receipt(guest))).rejects.toMatchObject({ status: 422, code: 'INVALID_FILE' });
    await expect(service.submitReceipt(user, receipt(user))).resolves.toEqual({ status: 'unverified' });
    expect(await service.getMine(user)).toMatchObject({
      view: { status: 'unverified' },
      receipt: { transactionRef: 'REF-1234', paidAmount: 4500, viewUrl: 'https://example.invalid/temporary-access' },
    });
    expect(files.signedUrl).toHaveBeenCalledWith({ publicId: receipt(user).receipt.publicId, format: 'pdf', resourceType: 'raw' });
    await expect(service.submitReceipt(user, receipt(user, 'NEW-REF'))).rejects.toMatchObject({
      status: 409, code: 'RECEIPT_ALREADY_SUBMITTED',
    });
  });
});

it('rejects underpayment, out-of-range dates and reused transaction references', async () => {
  await isolated(async (tx) => {
    const first = await owner(tx);
    const second = await owner(tx);
    const files = storage();
    const service = createVoucherService(tx, files, clock);
    await expect(service.submitReceipt(first, { ...receipt(first), paidAmount: 4499 })).rejects.toMatchObject({
      status: 422, details: { fields: expect.arrayContaining([expect.objectContaining({ path: 'paidAmount' })]) },
    });
    for (const paidOn of ['2026-12-02', '2026-12-04']) {
      await expect(service.submitReceipt(first, { ...receipt(first), paidOn })).rejects.toMatchObject({
        status: 422, details: { fields: expect.arrayContaining([expect.objectContaining({ path: 'paidOn' })]) },
      });
    }
    expect(files.verifyAsset).not.toHaveBeenCalled();
    await service.submitReceipt(first, receipt(first));
    await expect(tx.transaction((nested) => createVoucherService(nested, files, clock)
      .submitReceipt(second, receipt(second, ' REF-1234 ')))).rejects.toMatchObject({
      status: 409, code: 'DUPLICATE_TRANSACTION_REFERENCE',
    });
    const [unchanged] = await tx.select().from(vouchers).where(eq(vouchers.userId, second));
    expect(unchanged).toMatchObject({ status: 'pending', transactionRef: null });
  });
});
