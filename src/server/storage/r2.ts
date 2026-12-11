import 'server-only';
import { randomUUID } from 'node:crypto';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { documentsPdfPolicy } from '@/features/application/config';
import { isCurrentApplicationFile } from '@/features/application/schema/file-fields';
import { contentTypeForExtension, contentTypeSchema, extensions, type FileContentType } from '@/features/application/schema/file-ref';
import { loadR2Env, publicEnv } from '@/lib/env';
import { fileField, fileSlug } from '../application/file-fields';
import { RouteError } from '../auth/errors';

type Settings = ReturnType<typeof loadR2Env>;
type Upload = {
  userId: string; fieldPath: string; kind: 'application' | 'receipt';
  contentType: string; bytes: number; originalFilename: string;
};

export function r2Client(settings: Settings) {
  return new S3Client({
    region: 'auto', endpoint: `https://${settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: settings.R2_ACCESS_KEY_ID, secretAccessKey: settings.R2_SECRET_ACCESS_KEY },
  });
}

function invalidFile(path: string) {
  return new RouteError(422, 'INVALID_FILE', 'Choose a valid uploaded file.', undefined, {
    fields: [{ path, message: 'Upload a valid file for this field.' }],
  });
}

function fieldPolicy(path: string) {
  const field = fileField(path);
  if (!field || (field.kind === 'application' && !isCurrentApplicationFile(path))) {
    throw new RouteError(422, 'INVALID_FILE_FIELD', 'Choose an upload field from the application.');
  }
  if (path === 'documents.bundle') return { ...field, types: ['application/pdf'], maxBytes: documentsPdfPolicy({}).maxUploadBytes };
  return { ...field, types: publicEnv.NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES.map(contentTypeForExtension)
    .filter((type) => type && (!field.photo || type !== 'application/pdf')),
  maxBytes: Math.floor(publicEnv.NEXT_PUBLIC_MAX_UPLOAD_MB * 1024 * 1024) };
}

const signatures = { 'image/jpeg': [255, 216, 255], 'image/png': [137, 80, 78, 71], 'application/pdf': [37, 80, 68, 70] };
export function hasFileSignature(bytes: Uint8Array, type: FileContentType) {
  return signatures[type].every((value, index) => bytes[index] === value);
}

function disposition(filename: string | undefined, inline: boolean) {
  if (!filename) return inline ? 'inline' : 'attachment';
  const safe = filename.toWellFormed().replace(/[\x00-\x1f\x7f/\\]/g, '_');
  const ascii = safe.replace(/[^ -~]|["\\]/g, '_');
  const utf8 = encodeURIComponent(safe).replace(/['()*]/g, (character) => '%' + character.charCodeAt(0).toString(16));
  return `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

export function objectKey(prefix: string, userId: string, field: string, type: FileContentType) {
  return `${prefix}/${userId}/${fileSlug(field).replace(/[^\w-]/g, '-')}-${randomUUID()}.${extensions[type]}`;
}

export function createR2Storage(settings: Settings, client = r2Client(settings)) {
  const Bucket = settings.R2_BUCKET;
  return {
    async createUploadUrl(input: Upload) {
      const policy = fieldPolicy(input.fieldPath);
      if (policy.kind !== input.kind) throw new RouteError(422, 'INVALID_FILE_FIELD', 'Choose an upload field from the application.');
      const type = contentTypeSchema.safeParse(input.contentType).data;
      if (!type || !policy.types.includes(type) || input.bytes > policy.maxBytes || !Number.isSafeInteger(input.bytes) || input.bytes < 1 ||
        contentTypeForExtension(input.originalFilename.split('.').at(-1) ?? '') !== type) throw invalidFile(input.fieldPath);
      const key = objectKey(settings.R2_KEY_PREFIX, input.userId, input.fieldPath, type);
      const uploadUrl = await getSignedUrl(client, new PutObjectCommand({
        Bucket, Key: key, ContentType: type, ContentLength: input.bytes,
      }), { expiresIn: settings.R2_UPLOAD_URL_TTL_SECONDS, signableHeaders: new Set(['content-type', 'content-length']) });
      return { uploadUrl, key, headers: { 'Content-Type': type } };
    },
    async verifyObject(key: string, userId: string, field: string) {
      const policy = fieldPolicy(field);
      const prefix = `${settings.R2_KEY_PREFIX}/${userId}/${fileSlug(field)}-`;
      if (!key.startsWith(prefix) || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.(?:jpg|png|pdf)$/i.test(key.slice(prefix.length))) {
        throw invalidFile(field);
      }
      try {
        const info = await client.send(new HeadObjectCommand({ Bucket, Key: key }));
        const bytes = info.ContentLength;
        const contentType = contentTypeSchema.safeParse(info.ContentType).data;
        if (!bytes || bytes > policy.maxBytes || !contentType || !policy.types.includes(contentType) ||
          !key.endsWith('.' + extensions[contentType])) throw invalidFile(field);
        const part = await client.send(new GetObjectCommand({ Bucket, Key: key, Range: 'bytes=0-7', IfMatch: info.ETag }));
        if (!part.Body || !hasFileSignature(await part.Body.transformToByteArray(), contentType)) throw invalidFile(field);
        return { key, bytes, contentType };
      } catch (error) {
        if (error instanceof RouteError) throw error;
        const status = (error as { $metadata?: { httpStatusCode?: number } } | undefined)?.$metadata?.httpStatusCode;
        if (status === 404 || status === 412 || status === 416) throw invalidFile(field);
        throw new RouteError(502, 'UPLOAD_PROVIDER_UNAVAILABLE', 'Could not verify the upload. Try again.');
      }
    },
    signedUrl(key: string, { filename, inline = true }: { filename?: string; inline?: boolean } = {}) {
      return getSignedUrl(client, new GetObjectCommand({ Bucket, Key: key,
        ResponseContentDisposition: disposition(filename, inline) }), { expiresIn: settings.R2_SIGNED_URL_TTL_SECONDS });
    },
    async deleteObject(key: string, abortSignal?: AbortSignal) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }), { abortSignal });
    },
  };
}

export type AssetStorage = ReturnType<typeof createR2Storage>;
let client: AssetStorage | undefined;
const storage = () => client ??= createR2Storage(loadR2Env());
export const createUploadUrl: AssetStorage['createUploadUrl'] = (...args) => storage().createUploadUrl(...args);
export const verifyObject: AssetStorage['verifyObject'] = (...args) => storage().verifyObject(...args);
export const signedUrl: AssetStorage['signedUrl'] = (...args) => storage().signedUrl(...args);
export const deleteObject: AssetStorage['deleteObject'] = (...args) => storage().deleteObject(...args);
