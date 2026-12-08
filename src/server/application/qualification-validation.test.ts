import { expect, it, vi } from 'vitest';
import { config } from '@/features/application/__tests__/fixtures';
import * as storage from '../storage/r2';
import type { Database, Transaction } from '../db/connection';
import { createApplicationService } from './service';

vi.mock('server-only', () => ({}));

it('rejects a draft selecting both None and B1 with a 422 field error', async () => {
  const readLocked = vi.fn()
    .mockResolvedValueOnce([{ cnic: '3520212345671', mobile: '03001234567', email: 'candidate@example.invalid' }])
    .mockResolvedValueOnce([]);
  const tx = { select: () => ({ from: () => ({ where: () => ({ for: readLocked }) }) }) };
  const database = {
    transaction: (callback: (transaction: Transaction) => unknown) => callback(tx as unknown as Transaction),
  } as unknown as Database;
  const service = createApplicationService(database, storage, config, () => {
    throw new Error('Invalid drafts must stop before voucher issuance.');
  });

  await expect(service.saveDraft('fixture-owner', {
    version: null,
    values: { technical: { qualifications: [{ code: 'NONE' }, { code: 'B1', institute: 'Example' }] } },
  })).rejects.toMatchObject({
    status: 422, code: 'VALIDATION_ERROR',
    details: { fields: [{ path: 'technical.qualifications', message: 'None cannot be selected with another technical qualification.' }] },
  });
});
