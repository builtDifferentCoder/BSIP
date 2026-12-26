import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { expect, it, vi } from 'vitest';
import { applicationFixture, config } from '@/features/application/__tests__/fixtures';
import { submittedPatch } from '@/features/application/local-backup/editable';
import type { DraftValues } from '@/features/application/schema/draft';
import type { Database } from '../db/connection';
import { applicationEdits, users } from '../db/schema';
import { migrateTemporaryPostgres } from '../db/temporary-postgres.test-support';
import type { AssetStorage } from '../storage/r2';
import { buildVoucherView } from '../voucher/build';
import { voucherCandidate } from '../voucher/__tests__/fixtures';
import { createApplicationService } from './service';

vi.mock('server-only', () => ({}));

it('edits and removes draft academics, then audits appends and locks every saved submitted row', async () => {
  const pg = new PGlite();
  try {
    await migrateTemporaryPostgres(pg);
    const db = drizzle(pg);
    const [{ id: owner }] = await db.insert(users).values({
      fullName: 'Candidate Example', cnic: '1234512345671', mobile: '03001234567',
      email: 'candidate@example.invalid', passwordHash: 'fixture',
    }).returning({ id: users.id });
    const storage: AssetStorage = {
      verifyObject: async (key, _userId, path) => ({
        key, contentType: path === 'documents.bundle' ? 'application/pdf' : 'image/jpeg', bytes: 1024,
      }),
      signedUrl: async () => 'https://example.invalid/signed',
      deleteObject: async () => {},
      createUploadUrl: async () => { throw new Error('This test uses existing uploads.'); },
    };
    const service = createApplicationService(db as unknown as Database, storage, { ...config, closingDate: '2026-12-31' }, () => ({
      prefix: 'TEST-',
      bank: { bankName: 'Bank', accountTitle: 'Test', accountNumber: '1234', iban: 'PK00TEST', branch: '', branchCode: '' },
    }));
    const complete = applicationFixture('driver');
    const first = complete.academics![0];
    const second = { level: 'Matric' as const, institute: 'Second board', obtained: 75, total: 100 };
    const third = { level: 'Intermediate' as const, institute: 'Third board', obtained: 85, total: 100 };
    complete.academics = [first, second];

    await service.saveDraft(owner, { values: complete });
    const changedDraft = [{ ...first, institute: 'Draft first' }, { ...second, institute: 'Draft second' }];
    expect((await service.saveDraft(owner, { values: { ...complete, academics: changedDraft } })).application?.data.academics)
      .toEqual(changedDraft);
    for (const row of changedDraft) {
      const remaining = { institute: row.institute, obtained: row.obtained, total: row.total };
      expect((await service.saveDraft(owner, { values: { ...complete, academics: [row] } })).application?.data.academics)
        .toEqual([remaining]);
    }

    const voucher = await service.submit(owner, { values: complete });
    expect(voucher).toMatchObject({ status: 'pending', dueDate: '2026-12-31' });
    const view = buildVoucherView(voucher, voucherCandidate(voucher));
    expect(view.details).toContainEqual({ label: 'Due date', value: '31-Dec-2026' });
    const saved = (await service.getMine(owner)).application!;
    const appended = await service.updateSubmitted(owner, {
      version: saved.version, values: submittedPatch({ ...(saved.data as DraftValues), academics: [first, second, third] }),
    });
    expect(appended.application?.data.academics).toEqual([first, second, third]);
    const audit = () => db.select().from(applicationEdits).where(eq(applicationEdits.applicationId, voucher.applicationId));
    expect(await audit()).toMatchObject([{
      changedPaths: ['academics'], before: { academics: [first, second] }, after: { academics: [first, second, third] },
    }]);

    for (const [academics, path] of [
      [[first, { ...second, institute: 'Edited' }, third], 'academics.1.institute'],
      [[first], 'academics.1'],
      [[first, third], 'academics.1.institute'],
      [[second, first, third], 'academics.0.institute'],
      [[{ ...first, institute: 'Edited' }, second, third], 'academics.0.institute'],
      [[first, second, { ...third, obtained: 90 }], 'academics.2.obtained'],
    ] as const) {
      await expect(service.updateSubmitted(owner, { values: { academics } })).rejects.toMatchObject({
        status: 403, code: 'LOCKED_FIELD', details: { fields: expect.arrayContaining([expect.objectContaining({ path })]) },
      });
    }
    for (const [row, path] of [
      [{ ...third, level: undefined }, 'academics.3.level'],
      [{ ...third, institute: '' }, 'academics.3.institute'],
      [{ ...third, obtained: 101 }, 'academics.3.obtained'],
    ] as const) {
      await expect(service.updateSubmitted(owner, { values: { academics: [first, second, third, row] } })).rejects.toMatchObject({
        status: 422, code: 'VALIDATION_ERROR', details: { fields: expect.arrayContaining([expect.objectContaining({ path })]) },
      });
    }
    expect(await audit()).toHaveLength(1);
    expect((await service.getMine(owner)).application?.data.academics).toEqual([first, second, third]);
  } finally {
    await pg.close();
  }
}, 60_000);
