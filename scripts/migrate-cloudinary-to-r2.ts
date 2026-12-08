import { HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { createHash } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { extensions, contentTypeSchema, type FileContentType } from '../src/features/application/schema/file-ref';
import { loadDatabaseToolEnv } from './load-db-env';

type LegacySettings = { cloud: string; apiKey: string; secret: string };
type LegacyFile = {
  id: string; userId: string; source: string; field: string; type: string | null;
  bytes: number | null; filename: string | null; receipt: boolean;
};

function legacySettings(): LegacySettings {
  const { LEGACY_CLOUDINARY_CLOUD_NAME: cloud, LEGACY_CLOUDINARY_API_KEY: apiKey,
    LEGACY_CLOUDINARY_API_SECRET: secret } = process.env;
  if (!cloud || !/^[\w-]+$/.test(cloud) || !apiKey || !secret) throw new Error('Legacy credentials are required to apply the migration.');
  return { cloud, apiKey, secret };
}

// See https://cloudinary.com/documentation/control_access_to_media#providing_time_limited_access_to_private_media_assets
function downloadUrl(settings: LegacySettings, publicId: string, resource: 'image' | 'raw', format?: string) {
  const timestamp = Math.floor(Date.now() / 1000);
  const params = new URLSearchParams({
    expires_at: String(timestamp + 300), ...(format && { format }), public_id: publicId,
    timestamp: String(timestamp), type: 'authenticated',
  });
  const payload = [...params].map(([name, value]) => name + '=' + value).join('&');
  params.set('signature', createHash('sha1').update(payload + settings.secret).digest('hex'));
  params.set('api_key', settings.apiKey);
  const url = new URL(`https://api.cloudinary.com/v1_1/${settings.cloud}/${resource}/download`);
  url.search = params.toString();
  return url;
}

async function download(settings: LegacySettings, file: LegacyFile, type: FileContentType) {
  const formats = type === 'image/jpeg' ? ['jpg', 'jpeg'] : [extensions[type]];
  const urls = formats.map((format) => downloadUrl(settings, file.source, 'image', format));
  if (type === 'application/pdf') urls.push(downloadUrl(settings, file.source, 'raw'));
  for (const url of urls) {
    const response = await fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(60_000) });
    if (response.ok) return new Uint8Array(await response.arrayBuffer());
    await response.body?.cancel();
  }
  throw new Error('Legacy download returned no file.');
}

async function main() {
  const flags = process.argv.slice(2);
  if (flags.length > 1 || flags.some((flag) => flag !== '--apply' && flag !== '--dry-run')) throw new Error('Use --apply or --dry-run.');
  const apply = flags[0] === '--apply';
  loadDatabaseToolEnv();
  const { loadR2Env, requireDatabaseUrl } = await import('../src/lib/env');
  const { createDatabase } = await import('../src/server/db/connection');
  const { applicationDocuments, applications, vouchers } = await import('../src/server/db/schema');
  const { r2Client, hasFileSignature } = await import('../src/server/storage/r2');
  const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL_UNPOOLED'));
  try {
    const documents = await db.select({
      id: applicationDocuments.id, userId: applications.userId, source: applicationDocuments.storageKey,
      type: applicationDocuments.contentType, bytes: applicationDocuments.bytes, filename: applicationDocuments.originalFilename,
      field: applicationDocuments.fieldPath,
    }).from(applicationDocuments).innerJoin(applications, eq(applicationDocuments.applicationId, applications.id))
      .where(eq(applicationDocuments.storageLegacy, true)).orderBy(applicationDocuments.id);
    const receipts = await db.select({
      id: vouchers.id, userId: vouchers.userId, source: vouchers.receiptKey, type: vouchers.receiptContentType,
      bytes: vouchers.receiptBytes, filename: vouchers.receiptFilename,
    }).from(vouchers).where(eq(vouchers.storageLegacy, true)).orderBy(vouchers.id);
    const files: LegacyFile[] = [
      ...documents.map((row) => ({ ...row, receipt: false })),
      ...receipts.map((row) => ({ ...row, source: row.source ?? '', field: 'receipt', receipt: true })),
    ];
    const settings = apply && loadR2Env();
    const source = apply && legacySettings();
    const client = settings && r2Client(settings);
    let failed = 0;
    try {
      for (const [index, file] of files.entries()) {
        const label = (file.receipt ? 'Receipt' : 'Document') + ' ' + (index + 1);
        if (!settings || !source || !client) {
          console.log(label + ' would be copied.');
          continue;
        }
        try {
          const type = contentTypeSchema.parse(file.type);
          const data = await download(source, file, type);
          if (!hasFileSignature(data, type) || (file.bytes !== null && data.length !== file.bytes)) throw new Error('Unexpected legacy file data.');
          // Use the row UUID for a stable destination, so a retry replaces its own previous copy.
          const slug = file.field.replace(/[^\w-]+/g, '-');
          const Key = `${settings.R2_KEY_PREFIX}/${file.userId}/${slug}-${file.id}.${extensions[type]}`;
          const Bucket = settings.R2_BUCKET;
          await client.send(new PutObjectCommand({ Bucket, Key, Body: data, ContentType: type, ContentLength: data.length }));
          const head = await client.send(new HeadObjectCommand({ Bucket, Key }));
          if (head.ContentLength !== data.length || head.ContentType !== type) throw new Error('Copy verification failed.');
          const changed = await db.transaction(async (tx) => {
            await tx.execute(sql`SELECT set_config('basip.legacy_storage_migration', 'on', true)`);
            if (file.receipt) {
              return tx.update(vouchers).set({ receiptKey: Key, receiptContentType: type,
                receiptFilename: file.filename ?? 'receipt.' + extensions[type], receiptBytes: data.length, storageLegacy: false })
                .where(and(eq(vouchers.id, file.id), eq(vouchers.storageLegacy, true), eq(vouchers.receiptKey, file.source)))
                .returning({ id: vouchers.id });
            }
            return tx.update(applicationDocuments).set({ storageKey: Key, contentType: type, bytes: data.length, storageLegacy: false })
              .where(and(eq(applicationDocuments.id, file.id), eq(applicationDocuments.storageLegacy, true), eq(applicationDocuments.storageKey, file.source)))
              .returning({ id: applicationDocuments.id });
          });
          console.log(label + (changed.length ? ' copied and verified.' : ' changed during the copy. Check before rerunning.'));
        } catch {
          failed++;
          console.error(label + ' could not be migrated.');
        }
      }
    } finally {
      if (client) client.destroy();
    }
    console.log(`${files.length} eligible row(s), ${failed} failed.`);
    if (failed) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void main().catch(() => {
  console.error('Migration could not start. Check the arguments, environment settings and database schema.');
  process.exitCode = 1;
});
