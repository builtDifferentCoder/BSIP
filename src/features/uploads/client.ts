import { contentTypeForExtension, fileRefShape, type FileRef } from '@/features/application/schema/file-ref';
import { requestJson } from '@/features/application/client-api';
import type { FilePolicy } from '@/features/application/config';
import { z } from 'zod';

const presign = z.object({
  uploadUrl: z.url({ protocol: /^https$/ }),
  key: z.string(),
  headers: z.object({ 'Content-Type': z.string() }),
});
class UploadNetworkError extends Error {}

export function uploadSizeError(bytes: number, maxBytes: number) {
  const bytesPerMb = 1024 * 1024;
  if (bytes === 0) return 'Choose a file that is not empty.';
  if (bytes <= maxBytes) return '';
  const fileSize = Math.ceil((bytes / bytesPerMb) * 100) / 100;
  const limit = Number((maxBytes / bytesPerMb).toFixed(6));
  return `This file is ${fileSize} MB. The limit is ${limit} MB.`;
}

export function pickedFileError(file: File, policy: FilePolicy, photo = false) {
  const extension = file.name.match(/\.[^.]+$/)?.[0].toLowerCase();
  if (!extension || !policy.allowedUploadTypes.includes(extension) || contentTypeForExtension(extension) !== file.type ||
      (photo && extension === '.pdf')) return 'Choose an accepted file type.';
  return uploadSizeError(file.size, policy.maxUploadBytes);
}

function transfer({ uploadUrl, headers }: z.infer<typeof presign>, file: File, progress: (percent: number) => void, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal.addEventListener('abort', abort, { once: true });
    xhr.addEventListener('loadend', () => signal.removeEventListener('abort', abort));
    xhr.open('PUT', uploadUrl);
    xhr.timeout = 120_000;
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) progress(Math.round(100 * event.loaded / event.total));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error('Could not upload this file. Try again.'));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new UploadNetworkError('Upload interrupted. Try again.'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled.', 'AbortError'));
    xhr.send(file);
  });
}

export async function uploadDocument(
  fieldPath: string, file: File, maxBytes: number, progress: (percent: number) => void, signal: AbortSignal,
): Promise<FileRef> {
  const sizeError = uploadSizeError(file.size, maxBytes);
  if (sizeError) throw new Error(sizeError);
  const uploadName = file.type === 'image/jpeg' ? file.name.replace(/\.[^.]+$/, '') + '.jpg' : file.name;
  const signed = presign.parse(await requestJson('/api/uploads/sign', 'POST', {
    fieldPath, originalFilename: uploadName, contentType: file.type, bytes: file.size,
  }, signal));
  try {
    await transfer(signed, file, progress, signal);
  } catch (error) {
    if (!(error instanceof UploadNetworkError)) throw error;
    await transfer(signed, file, progress, signal);
  }
  return fileRefShape.parse({ key: signed.key, originalFilename: file.name, bytes: file.size, contentType: file.type });
}
