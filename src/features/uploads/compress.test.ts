import { afterEach, expect, it, vi } from 'vitest';
import imageCompression from 'browser-image-compression';
import { prepareDocument } from './compress';

vi.mock('browser-image-compression', () => ({ default: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('reduces JPEG quality until a large image meets the configured limit', async () => {
  vi.stubGlobal('window', { location: { origin: 'https://portal.example.invalid' } });
  const original = new File([new Uint8Array(5 * 1024 * 1024)], 'photo.png', { type: 'image/png' });
  const compressor = vi.mocked(imageCompression);
  compressor.mockResolvedValueOnce(new File([new Uint8Array(530 * 1024)], 'converted.jpg'))
    .mockResolvedValueOnce(new File([new Uint8Array(490 * 1024)], 'converted.jpg'));
  const result = await prepareDocument(original, { maxEdge: 800, targetKB: 500 });
  expect(result).toMatchObject({ name: 'photo.png', type: 'image/jpeg', size: 490 * 1024 });
  expect(compressor).toHaveBeenNthCalledWith(1, original, expect.objectContaining({
    initialQuality: 0.8, maxWidthOrHeight: 800, preserveExif: false, useWebWorker: true,
  }));
  expect(compressor).toHaveBeenNthCalledWith(2, original, expect.objectContaining({ initialQuality: 0.75 }));
});

it('keeps PDFs as picked and lets the compressor resize an image if the quality passes miss the target', async () => {
  const pdf = new File(['example'], 'file.pdf', { type: 'application/pdf' });
  expect(await prepareDocument(pdf, { maxEdge: 2000, targetKB: 500 })).toBe(pdf);
  expect(imageCompression).not.toHaveBeenCalled();

  vi.stubGlobal('window', { location: { origin: 'https://portal.example.invalid' } });
  const image = new File(['example'], 'file.jpg', { type: 'image/jpeg' });
  const compressor = vi.mocked(imageCompression);
  for (let attempt = 0; attempt < 5; attempt++) {
    compressor.mockResolvedValueOnce(new File([new Uint8Array(510 * 1024)], 'converted.jpg'));
  }
  compressor.mockResolvedValueOnce(new File([new Uint8Array(496 * 1024)], 'converted.jpg'));
  const result = await prepareDocument(image, { maxEdge: 2000, targetKB: 500 });
  expect(result.size).toBe(496 * 1024);
  expect(compressor).toHaveBeenCalledTimes(6);
  expect(compressor).toHaveBeenLastCalledWith(image, expect.objectContaining({
    initialQuality: 0.6, maxWidthOrHeight: 2000, maxSizeMB: 500 / 1024, maxIteration: 5,
  }));
});
