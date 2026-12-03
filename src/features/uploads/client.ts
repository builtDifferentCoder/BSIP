import { fileRefShape, type FileRef } from '@/features/application/schema/file-ref';
import { requestJson } from '@/features/application/client-api';
import type { FilePolicy } from '@/features/application/config';
import { z } from 'zod';

const uploadSignature = z.object({
  cloudName: z.string().regex(/^[a-z0-9_-]+$/i),
  apiKey: z.string(),
  resourceType: z.literal('auto'),
  signature: z.string(),
  uploadParams: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
});

class UploadNetworkError extends Error {}

export function pickedFileError(file: File, policy: FilePolicy, photo = false) {
  const extension = file.name.match(/\.[^.]+$/)?.[0].toLowerCase();
  const mime: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.pdf': 'application/pdf' };
  if (!extension || !policy.allowedUploadTypes.includes(extension) || mime[extension] !== file.type ||
      (photo && extension === '.pdf')) return 'Choose an accepted file type.';
  if (!file.size || file.size > policy.maxUploadBytes) {
    return 'Each file must be within ' + policy.maxUploadBytes / (1024 * 1024) + ' MB.';
  }
  return '';
}

function transfer(endpoint: URL, payload: FormData, progress: (percent: number) => void, signal: AbortSignal) {
  return new Promise<unknown>((resolve, reject) => {
    signal.throwIfAborted();
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal.addEventListener('abort', abort, { once: true });
    xhr.addEventListener('loadend', () => signal.removeEventListener('abort', abort));
    xhr.open('POST', endpoint.href);
    xhr.timeout = 120_000;
    xhr.responseType = 'json';
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) progress(Math.round(100 * event.loaded / event.total));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response as unknown);
      else reject(new Error('Could not upload this file. Try again.'));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new UploadNetworkError('Upload interrupted. Try again.'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled.', 'AbortError'));
    xhr.send(payload);
  });
}

const providerFile = z.object({
  public_id: z.string(), secure_url: z.string(), format: z.string().optional(),
  bytes: z.number(), resource_type: z.string(),
});

export async function uploadDocument(
  fieldPath: string, file: File, progress: (percent: number) => void, signal: AbortSignal,
): Promise<FileRef> {
  const uploadName = file.type === 'image/jpeg' ? file.name.replace(/\.[^.]+$/, '') + '.jpg' : file.name;
  for (let attempt = 0; ; attempt++) {
    try {
      const signed = uploadSignature.parse(await requestJson('/api/uploads/sign', 'POST', {
        fieldPath, fileName: uploadName, fileType: file.type, bytes: file.size,
      }, signal));
      const payload = new FormData();
      payload.set('file', file, uploadName);
      payload.set('api_key', signed.apiKey);
      payload.set('signature', signed.signature);
      for (const [key, value] of Object.entries(signed.uploadParams)) payload.set(key, String(value));
      const endpoint = new URL('/v1_1/' + signed.cloudName + '/' + signed.resourceType + '/upload', 'https://api.cloudinary.com');
      const uploaded = providerFile.parse(await transfer(endpoint, payload, progress, signal));
      return fileRefShape.parse({
        publicId: uploaded.public_id, secureUrl: uploaded.secure_url,
        format: uploaded.format ?? (uploaded.public_id.endsWith('.pdf') ? 'pdf' : undefined),
        bytes: uploaded.bytes, originalFilename: file.name, resourceType: uploaded.resource_type,
      });
    } catch (error) {
      if (attempt || !(error instanceof UploadNetworkError || error instanceof TypeError) || !navigator.onLine) throw error;
      progress(0);
    }
  }
}
