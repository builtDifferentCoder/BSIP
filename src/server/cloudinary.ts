import 'server-only';
import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { z } from 'zod';
import { loadCloudinaryEnv, publicEnv } from '@/lib/env';
import { documentsPdfPolicy } from '@/features/application/config';
import { fileRefSchema, type FileRef } from '@/features/application/schema/file-ref';
import { RouteError } from './auth/errors';
import { fileField, fileSlug } from './application/file-fields';

const resourceSchema = z.object({
  public_id: z.string(), secure_url: z.url({ protocol: /^https$/ }),
  format: z.string().optional(), bytes: z.number().int().positive(),
  resource_type: z.enum(['image', 'raw']), type: z.literal('authenticated'),
});

function cloudSettings() {
  const settings = loadCloudinaryEnv();
  cloudinary.config({
    cloud_name: settings.CLOUDINARY_CLOUD_NAME, api_key: settings.CLOUDINARY_API_KEY,
    api_secret: settings.CLOUDINARY_API_SECRET, secure: true,
  });
  return settings;
}

function fieldPolicy(path: string) {
  const field = fileField(path);
  if (!field) throw new RouteError(422, 'INVALID_FILE_FIELD', 'Choose an upload field from the application.');
  if (path === 'documents.bundle') return { ...field, allowedFormats: ['pdf'],
    maxBytes: documentsPdfPolicy({}).maxUploadBytes };
  const allowedFormats = [...new Set(publicEnv.NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES.map((value) =>
    value === '.jpeg' ? 'jpg' : value.slice(1)))].filter((value) =>
    ['jpg', 'png', 'pdf'].includes(value) && (!field.photo || value !== 'pdf'));
  return { ...field, allowedFormats, maxBytes: Math.floor(publicEnv.NEXT_PUBLIC_MAX_UPLOAD_MB * 1024 * 1024) };
}

export function signUpload(input: { userId: string; fieldPath: string; kind: 'receipt' | 'application'; isImage: boolean }) {
  const policy = fieldPolicy(input.fieldPath);
  if (policy.kind !== input.kind) throw new RouteError(422, 'INVALID_FILE_FIELD', 'Choose an upload field from the application.');
  const settings = cloudSettings();
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = settings.CLOUDINARY_UPLOAD_FOLDER + '/' + input.userId;
  const publicId = folder + '/' + fileSlug(input.fieldPath) + '-' + randomUUID();
  const maxEdge = policy.photo ? settings.NEXT_PUBLIC_IMAGE_MAX_PX_PHOTO : settings.NEXT_PUBLIC_IMAGE_MAX_PX_DOC;
  const transformation = input.isImage ? `c_limit,w_${maxEdge},h_${maxEdge},q_auto:good` : undefined;
  const eager = input.kind === 'receipt' && !input.isImage ? 'pg_1/jpg' : undefined;
  const uploadParams = {
    timestamp, public_id: publicId, type: 'authenticated' as const, overwrite: false,
    allowed_formats: policy.allowedFormats.join(','), ...(transformation && { transformation }), ...(eager && { eager }),
  };

  return {
    cloudName: settings.CLOUDINARY_CLOUD_NAME, apiKey: settings.CLOUDINARY_API_KEY,
    timestamp, signature: cloudinary.utils.api_sign_request(uploadParams, settings.CLOUDINARY_API_SECRET),
    folder, publicId, type: 'authenticated' as const, resourceType: 'auto' as const,
    allowedFormats: policy.allowedFormats, maxBytes: policy.maxBytes, transformation, uploadParams,
  };
}

export function ownsUpload(publicId: string, userId: string, path: string) {
  const prefix = loadCloudinaryEnv().CLOUDINARY_UPLOAD_FOLDER + '/' + userId + '/';
  const name = publicId.slice(prefix.length);
  return publicId.startsWith(prefix) && /^[A-Za-z0-9_-]+(?:\.[a-z]+)?$/.test(name)
    && name.startsWith('receipt-') === (path === 'receipt');
}

export async function verifyAsset(publicId: string, userId: string, path: string, hint: FileRef): Promise<FileRef> {
  const invalid = () => new RouteError(422, 'INVALID_FILE', 'Choose a valid uploaded file.', undefined, {
    fields: [{ path, message: 'Upload a valid file for this field.' }],
  });
  if (!ownsUpload(publicId, userId, path)) throw invalid();
  cloudSettings();
  let resource: unknown;
  try {
    resource = await cloudinary.api.resource(publicId, { resource_type: hint.resourceType, type: 'authenticated' });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'http_code' in error && error.http_code === 404) throw invalid();
    throw new RouteError(502, 'UPLOAD_PROVIDER_UNAVAILABLE', 'Could not verify the upload. Try again.');
  }
  const parsed = resourceSchema.safeParse(resource);
  if (!parsed.success || parsed.data.public_id !== publicId || parsed.data.resource_type !== hint.resourceType) throw invalid();
  const { bytes, secure_url, resource_type } = parsed.data;
  const policy = fieldPolicy(path);
  const format = parsed.data.format ?? (resource_type === 'raw' && publicId.endsWith('.pdf') ? 'pdf' : undefined);
  if (resource_type === 'raw' && format !== 'pdf') throw invalid();
  const canonical = fileRefSchema({
    maxUploadBytes: policy.maxBytes, allowedUploadTypes: policy.allowedFormats,
  }).safeParse({ publicId, secureUrl: secure_url, format, bytes,
    originalFilename: hint.originalFilename, resourceType: resource_type });
  if (!canonical.success) throw invalid();
  return canonical.data;
}

export function signedUrl(file: Pick<FileRef, 'publicId' | 'format' | 'resourceType'>,
  ttl = loadCloudinaryEnv().CLOUDINARY_SIGNED_URL_TTL_SECONDS) {
  cloudSettings();
  return cloudinary.utils.private_download_url(file.publicId, file.resourceType === 'raw' ? '' : file.format, {
    resource_type: file.resourceType, type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + ttl,
  });
}

export function receiptPageImage(publicId: string) {
  cloudSettings();
  return cloudinary.url(publicId, {
    resource_type: 'image', type: 'authenticated', sign_url: true, format: 'jpg', page: 1,
  });
}

export async function deleteAsset(file: { publicId: string; resourceType: string; deliveryType: string }) {
  cloudSettings();
  const options = {
    resource_type: file.resourceType, type: file.deliveryType, invalidate: true, timeout: 5000,
  };
  const result: { result?: unknown } = await cloudinary.uploader.destroy(file.publicId, options);
  if (result.result !== 'ok' && result.result !== 'not found') {
    throw new Error('Cloudinary did not confirm deletion.');
  }
}

export type AssetStorage = Pick<typeof import('./cloudinary'), 'verifyAsset' | 'signedUrl' | 'deleteAsset' | 'signUpload'>;
