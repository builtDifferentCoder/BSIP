import imageCompression from 'browser-image-compression';

export type ImageSettings = { maxEdge: number; targetKB: number };

export async function prepareDocument(file: File, settings: ImageSettings, signal?: AbortSignal) {
  if (file.type === 'application/pdf') return file;

  const target = settings.targetKB * 1024;
  const options = {
    maxWidthOrHeight: settings.maxEdge,
    fileType: 'image/jpeg',
    preserveExif: false,
    useWebWorker: true,
    libURL: new URL('/apply/image-worker', window.location.origin).href,
    signal,
  };
  let compressed: Blob | undefined;
  for (const quality of [0.8, 0.75, 0.7, 0.65, 0.6]) {
    compressed = await imageCompression(file, {
      ...options,
      maxSizeMB: Infinity,
      initialQuality: quality,
      maxIteration: 0,
    });
    if (compressed.size <= target) break;
  }
  if (!compressed) throw new Error('Could not compress the image.');
  if (compressed.size > target) {
    const resized = await imageCompression(file, {
      ...options,
      maxSizeMB: target / (1024 * 1024),
      initialQuality: 0.6,
      maxIteration: 5,
    });
    if (resized.size < compressed.size) compressed = resized;
  }
  return new File([compressed], file.name, {
    type: 'image/jpeg', lastModified: file.lastModified,
  });
}
