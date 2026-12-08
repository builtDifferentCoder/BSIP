import { GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { createR2Storage, objectKey, r2Client } from './r2';

vi.mock('server-only', () => ({}));

const settings = {
  R2_ACCOUNT_ID: 'a'.repeat(32), R2_ACCESS_KEY_ID: 'example', R2_SECRET_ACCESS_KEY: 'test-key',
  R2_BUCKET: 'storage-test', R2_KEY_PREFIX: 'basip', R2_UPLOAD_URL_TTL_SECONDS: 300, R2_SIGNED_URL_TTL_SECONDS: 600,
};
const userId = '35241be5-83ba-43b9-8c54-84c6422e0e89';

it('presigns Content-Type and Content-Length without sending an S3 request', async () => {
  const client = r2Client(settings);
  const send = vi.spyOn(client as unknown as { send(command: unknown): Promise<unknown> }, 'send');
  const storage = createR2Storage(settings, client);
  const input = { userId, fieldPath: 'personal.photo', kind: 'application' as const,
    originalFilename: 'photo.jpg', contentType: 'image/jpeg', bytes: 200 };
  const result = await storage.createUploadUrl(input);
  expect(result.key).toMatch(new RegExp('^basip/' + userId + '/personal-photo-[\\w-]+\\.jpg$'));
  expect(result.headers).toEqual({ 'Content-Type': 'image/jpeg' });
  const params = new URL(result.uploadUrl).searchParams;
  expect(params.get('X-Amz-SignedHeaders')?.split(';')).toEqual(expect.arrayContaining(['content-length', 'content-type']));
  expect(params.get('X-Amz-Expires')).toBe('300');
  expect(send).not.toHaveBeenCalled();
  for (const patch of [
    { fieldPath: 'unknown' }, { fieldPath: 'documents.bundle' }, { bytes: 1_000_000_000 },
    { contentType: 'application/pdf', originalFilename: 'photo.pdf' },
  ]) await expect(storage.createUploadUrl({ ...input, ...patch })).rejects.toMatchObject({ status: 422 });
  const view = await storage.signedUrl(result.key, { filename: 'test photo.jpg', inline: false });
  expect(new URL(view).searchParams.get('response-content-disposition')).toContain('attachment; filename="test photo.jpg"');
});

it('verifies size, content type, ownership and magic bytes with HEAD and ranged GET', async () => {
  const client = r2Client(settings);
  const send = vi.spyOn(client as unknown as { send(command: unknown): Promise<unknown> }, 'send');
  const storage = createR2Storage(settings, client);
  const key = objectKey('basip', userId, 'documents.bundle', 'application/pdf');
  await expect(storage.verifyObject(key, 'different-user', 'documents.bundle')).rejects.toMatchObject({ status: 422 });
  expect(send).not.toHaveBeenCalled();
  send.mockRejectedValueOnce({ $metadata: { httpStatusCode: 404 } });
  await expect(storage.verifyObject(key, userId, 'documents.bundle')).rejects.toMatchObject({ status: 422 });
  for (const invalid of [
    { ContentLength: 1_000_000_000, ContentType: 'application/pdf' },
    { ContentLength: 100, ContentType: 'image/jpeg' },
    { ContentLength: 0, ContentType: 'application/pdf' },
  ]) {
    send.mockResolvedValueOnce(invalid);
    await expect(storage.verifyObject(key, userId, 'documents.bundle')).rejects.toMatchObject({ status: 422 });
  }
  send.mockResolvedValueOnce({ ContentLength: 120, ContentType: 'application/pdf', ETag: 'fixture' });
  send.mockResolvedValueOnce({ Body: { transformToByteArray: async () => Buffer.from('fake pdf') } });
  await expect(storage.verifyObject(key, userId, 'documents.bundle')).rejects.toMatchObject({ status: 422 });
  send.mockResolvedValueOnce({ ContentLength: 120, ContentType: 'application/pdf', ETag: 'fixture' });
  send.mockResolvedValueOnce({ Body: { transformToByteArray: async () => Buffer.from('%PDF-1.4') } });
  await expect(storage.verifyObject(key, userId, 'documents.bundle')).resolves.toEqual({ key, bytes: 120, contentType: 'application/pdf' });
  expect(send.mock.calls.at(-2)?.[0]).toBeInstanceOf(HeadObjectCommand);
  expect(send.mock.calls.at(-1)?.[0]).toBeInstanceOf(GetObjectCommand);
  expect(send.mock.calls.at(-1)?.[0]).toMatchObject({ input: {
    Bucket: settings.R2_BUCKET, Key: key, Range: 'bytes=0-7', IfMatch: 'fixture',
  } });
});

it('keeps the retired storage package out of application imports', () => {
  const retiredPackage = 'cloud' + 'inary';
  const dependency = new RegExp(`(?:from\\s+|import\\s*\\(\\s*|require\\s*\\(\\s*)['"]${retiredPackage}['"]`);
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file));
  expect(files.filter((file) => dependency.test(readFileSync('src/' + file, 'utf8')))).toEqual([]);
});
