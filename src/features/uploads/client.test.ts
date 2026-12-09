import { expect, it, vi } from 'vitest';
import { pickedFileError, uploadDocument } from './client';

it('reports the PDF size before selecting or uploading an oversized file', async () => {
  const mb = 1024 * 1024;
  const maxUploadBytes = 10 * mb;
  const file = new File([new Uint8Array(12.5 * mb)], 'bundle.pdf', { type: 'application/pdf' });
  const message = 'This file is 12.5 MB. The limit is 10 MB.';
  expect(pickedFileError(file, { maxUploadBytes, allowedUploadTypes: ['.pdf'] })).toBe(message);
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  try {
    await expect(uploadDocument('documents.bundle', file, maxUploadBytes, vi.fn(), new AbortController().signal)).rejects.toThrow(message);
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
