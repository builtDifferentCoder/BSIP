import { eq, inArray, sql } from 'drizzle-orm';
import { loadDatabaseToolEnv } from './load-db-env';
import { createDatabase } from '../src/server/db/connection';
import { applications, applicationDocuments, pendingAssetDeletions } from '../src/server/db/schema';

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.some((arg) => arg !== '--apply' && arg !== '--dry-run')) {
    console.error('Usage: migrate-form-2026-12-04.ts [--dry-run | --apply]');
    process.exitCode = 1;
    return;
  }
  const apply = args[0] === '--apply';
  loadDatabaseToolEnv();
  const { isProductionDeployment, requireDatabaseUrl } = await import('../src/lib/env');
  if (apply && isProductionDeployment()) {
    console.error('--apply is disabled in production.');
    process.exitCode = 1;
    return;
  }

  const { migrateSavedForm, migratedTechnicalCertificatePath } = await import('../src/features/application/migrate-form-2026-12-04');
  const { isRetiredApplicationFilePath } = await import('../src/features/application/schema/file-fields');
  const { db, pool } = createDatabase(requireDatabaseUrl('DATABASE_URL'));
  console.log(apply ? 'Apply mode' : 'Dry run (read only)');
  try {
    const cleanup = await db.transaction(async (tx) => {
      if (apply) {
        // The migration is the only writer while the two submission locks are suspended.
        // PostgreSQL rolls back the trigger changes if the transaction fails.
        await tx.execute(sql`LOCK TABLE users IN EXCLUSIVE MODE`);
        await tx.execute(sql`LOCK TABLE applications, application_documents IN ACCESS EXCLUSIVE MODE`);
        await tx.execute(sql`ALTER TABLE applications DISABLE TRIGGER applications_lock_submitted`);
        await tx.execute(sql`ALTER TABLE application_documents DISABLE TRIGGER application_documents_lock_submitted`);
      }
      const rows = await tx.select().from(applications).orderBy(applications.id);
      const files = await tx.select().from(applicationDocuments);
      const byApplication = new Map<string, typeof files>();
      for (const file of files) {
        const grouped = byApplication.get(file.applicationId) ?? [];
        grouped.push(file);
        byApplication.set(file.applicationId, grouped);
      }
      let changed = 0;
      let removed = 0;
      let moved = 0;
      let retained = 0;
      for (const row of rows) {
        const submitted = row.status === 'submitted';
        const { data, changes, centre } = migrateSavedForm(row.data, submitted, row.testCentre);
        const documents = byApplication.get(row.id) ?? [];
        const retired = documents.filter(({ fieldPath }) => isRetiredApplicationFilePath(fieldPath));
        const obsolete = submitted ? [] : retired;
        const remapped = documents.flatMap((file) => {
          const path = migratedTechnicalCertificatePath(file.fieldPath, data);
          return path !== file.fieldPath && !documents.some(({ fieldPath, position }) =>
            fieldPath === path && position === file.position) ? [{ file, path }] : [];
        });
        if (obsolete.length) changes.push(`delete ${obsolete.length} retired draft document(s)`);
        if (remapped.length) changes.push(`move ${remapped.length} technical certificate(s)`);
        if (submitted) retained += retired.length;
        console.log(`${row.id} [${row.status}] ${changes.join(', ') || 'unchanged'}${submitted && retired.length ? `; keep ${retired.length} older document(s)` : ''}`);
        if (!changes.length) continue;
        changed++;
        removed += obsolete.length;
        moved += remapped.length;
        if (!apply) continue;

        await tx.update(applications).set({
          data, testCentre: centre, version: row.version + 1,
        }).where(eq(applications.id, row.id));
        if (obsolete.length) {
          await tx.insert(pendingAssetDeletions).values(obsolete.map((file) => ({
            userId: row.userId, publicId: file.cloudinaryPublicId,
            resourceType: file.resourceType, deliveryType: file.deliveryType,
          }))).onConflictDoNothing();
          await tx.delete(applicationDocuments).where(inArray(applicationDocuments.id, obsolete.map(({ id }) => id)));
        }
        for (const { file, path } of remapped) {
          await tx.update(applicationDocuments).set({ fieldPath: path }).where(eq(applicationDocuments.id, file.id));
        }
      }
      console.log(`Rows: ${rows.length}, ${changed} changed, ${removed} draft document(s) removed, ${moved} certificate(s) moved, ${retained} submitted older document(s) retained.`);
      if (!apply) return [];
      await tx.execute(sql`ALTER TABLE application_documents ENABLE TRIGGER application_documents_lock_submitted`);
      await tx.execute(sql`ALTER TABLE applications ENABLE TRIGGER applications_lock_submitted`);
      return tx.select({ userId: pendingAssetDeletions.userId, count: sql<number>`count(*)::int` })
        .from(pendingAssetDeletions).groupBy(pendingAssetDeletions.userId);
    }, { accessMode: apply ? 'read write' : 'read only' });
    if (cleanup.length) {
      const { createApplicationService } = await import('../src/server/application/service');
      const cloudinary = await import('../src/server/cloudinary');
      const { applicationSettings, voucherSettings } = await import('../src/server/application/settings');
      const service = createApplicationService(db, cloudinary, applicationSettings(), voucherSettings);
      for (const { userId, count } of cleanup) {
        for (let batch = 0; batch < Math.ceil(count / 10); batch++) await service.retryAssetDeletions(userId);
      }
      const [remaining] = await db.select({ count: sql<number>`count(*)::int` }).from(pendingAssetDeletions);
      console.log(`Cloudinary deletion jobs still queued: ${remaining.count}.`);
    }
  } finally {
    await pool.end();
  }
}

void main().catch((error: unknown) => {
  let cause: unknown = error;
  const codes: string[] = [];
  while (cause && typeof cause === 'object') {
    if ('code' in cause && typeof cause.code === 'string' && /^[A-Z0-9_-]+$/.test(cause.code)) codes.push(cause.code);
    cause = cause instanceof Error ? cause.cause : undefined;
  }
  const code = codes.join(', ');
  console.error('Migration failed. Check the database settings, connectivity and schema.' + (code ? ' Error code: ' + code : ''));
  process.exitCode = 1;
});
