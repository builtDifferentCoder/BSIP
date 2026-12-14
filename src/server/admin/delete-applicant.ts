import 'server-only';
import { eq, or, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { cnicMismatch, deleteApplicantSchema, hasPaymentRecord } from '@/features/admin/delete-applicant';
import { deleteReasonLabel } from '@/features/admin/delete-reasons';
import { postKeys } from '@/features/application/data/posts';
import { cnicSchema } from '@/features/application/schema/cnic';
import { valueAtPath } from '@/features/application/locked-fields';
import { auditLog } from '../admin-auth/audit';
import { RouteError } from '../auth/errors';
import type { Database } from '../db/connection';
import { databaseErrorSummary } from '../db/errors';
import {
  admins, applications, applicationDocuments, applicationEdits, loginAttempts,
  passwordResetAttempts, passwordResetTokens, pendingAssetDeletions, pendingStorageDeletions, users, vouchers,
} from '../db/schema';
import { processStorageDeletions } from '../storage/pending-deletions';

type Input = z.output<typeof deleteApplicantSchema>;
type Job = typeof pendingStorageDeletions.$inferInsert;

export async function deleteApplicant(db: Database, id: string, adminId: string, ip: string, input: Input) {
  const jobs = await db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL basip.admin_delete = 'on'`);
    const [account] = await tx.select().from(users).where(eq(users.id, id)).for('update');
    if (!account) throw new RouteError(404, 'APPLICANT_NOT_FOUND', 'This applicant could not be found.');

    const [application] = await tx.select().from(applications).where(eq(applications.userId, id)).for('update');
    const payments = await tx.select().from(vouchers).where(eq(vouchers.userId, id)).orderBy(vouchers.id).for('update');
    const voucher = payments.find((payment) => payment.applicationId === application?.id) ?? payments[0];
    const [admin] = await tx.select({ isSuper: admins.isSuper }).from(admins).where(eq(admins.id, adminId)).for('share');
    if (!admin) throw new RouteError(401, 'UNAUTHENTICATED', 'Log in as an admin to continue.');

    const status = voucher?.status ?? (application?.status === 'submitted' ? 'pending' : 'not_submitted');
    if (!admin.isSuper && payments.some((payment) => hasPaymentRecord(payment.status) || payment.receiptKey)) {
      throw new RouteError(403, 'PAYMENT_RECORD', 'Only a super admin can delete an applicant who has uploaded a payment receipt.');
    }
    const cnic = cnicSchema.safeParse(account.cnic ?? application?.cnic ?? valueAtPath(application?.data, 'personal.cnic'));
    if (!cnic.success || cnic.data !== input.confirmCnic) {
      throw new RouteError(422, 'CNIC_MISMATCH', cnicMismatch);
    }

    const assets = new Map<string, Job>();
    function queue(storageKey: string, storageLegacy: boolean) {
      const provider = storageLegacy ? 'cloudinary' : 'r2';
      if (storageKey) assets.set(provider + ':' + storageKey, { provider, storageKey });
    }
    if (application) {
      const documents = await tx.select({
        storageKey: applicationDocuments.storageKey, storageLegacy: applicationDocuments.storageLegacy,
      }).from(applicationDocuments).where(eq(applicationDocuments.applicationId, application.id)).for('update');
      for (const file of documents) queue(file.storageKey, file.storageLegacy);
    }
    for (const payment of payments) {
      if (payment.receiptKey) queue(payment.receiptKey, payment.storageLegacy);
    }
    const previousJobs = await tx.select().from(pendingAssetDeletions).where(eq(pendingAssetDeletions.userId, id));
    for (const file of previousJobs) queue(file.storageKey, file.storageLegacy);
    const pending = assets.size ? await tx.insert(pendingStorageDeletions).values([...assets.values()]).returning() : [];

    const storedName = valueAtPath(application?.data, 'personal.fullName');
    // Redact identifiers if staff included the candidate's contact details in the explanation.
    let reason = deleteReasonLabel(input.reasonCode, input.reasonText).replace(/\d(?:[\s-]*\d){12}/g, (value) =>
      cnicSchema.safeParse(value).data === cnic.data ? '[CNIC redacted]' : value);
    for (const value of [account.email, account.mobile]) {
      if (value) reason = reason.replaceAll(value, '[contact redacted]');
    }
    const selectedPosts = voucher?.posts ?? application?.posts ?? application?.data.posts;
    const posts = Array.isArray(selectedPosts) ? postKeys.filter((key) => selectedPosts.includes(key)) : [];
    await auditLog(tx, adminId, 'applicant.delete', { type: 'applicant', id }, {
      reasonCode: input.reasonCode, reason, name: application?.fullName ?? (typeof storedName === 'string' && storedName.trim() ? storedName : account.fullName),
      cnicLast4: cnic.data.slice(-4), voucherNo: voucher?.voucherNo ?? null, voucherStatus: status,
      amount: voucher?.amount ?? null, posts,
      submittedAt: application?.submittedAt?.toISOString() ?? null,
    }, ip);

    await tx.delete(applicationEdits).where(or(eq(applicationEdits.userId, id),
      application ? eq(applicationEdits.applicationId, application.id) : undefined));
    if (application) await tx.delete(applicationDocuments).where(eq(applicationDocuments.applicationId, application.id));
    await tx.delete(vouchers).where(eq(vouchers.userId, id));
    if (application) await tx.delete(applications).where(eq(applications.id, application.id));
    await tx.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, id));
    await tx.delete(pendingAssetDeletions).where(eq(pendingAssetDeletions.userId, id));
    // A historical draft can contain a CNIC since claimed by a different account.
    const [currentOwner] = account.cnic ? [] : await tx.select({ id: users.id }).from(users).where(eq(users.cnic, cnic.data));
    if (!currentOwner) {
      await tx.delete(loginAttempts).where(eq(loginAttempts.cnic, cnic.data));
      await tx.delete(passwordResetAttempts).where(eq(passwordResetAttempts.cnic, cnic.data));
    }
    await tx.delete(users).where(eq(users.id, id));
    return pending;
  }).catch((error: unknown) => {
    if (error instanceof RouteError) throw error;
    console.error('applicant.delete failed and was rolled back: ' + databaseErrorSummary(error));
    throw new RouteError(500, 'APPLICANT_DELETE_FAILED', 'Could not delete the applicant. Nothing was changed.');
  });

  const result = await processStorageDeletions(db, jobs);
  return { deleted: true, filesPending: result.filesPending };
}
