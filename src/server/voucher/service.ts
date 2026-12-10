import 'server-only';
import { candidateRejectionReason } from '@/features/voucher/presentation';
import { and, eq } from 'drizzle-orm';
import { valueAtPath } from '@/features/application/locked-fields';
import { readTechnicalQualification } from '@/features/application/schema/licence-drafts';
import { contentTypeSchema, fileIdentitySchema } from '@/features/application/schema/file-ref';
import { receiptSchema, type ReceiptConfig } from '@/features/application/schema/receipt';
import { RouteError } from '../auth/errors';
import { applicationSettings, portalDate } from '../application/settings';
import * as r2 from '../storage/r2';
import type { AssetStorage } from '../storage/r2';
import type { Database, Transaction } from '../db/connection';
import { toFileRef } from '../application/documents';
import { applicationDocuments, applications, vouchers, type Voucher } from '../db/schema';
import { buildVoucherView } from './build';

type ReceiptStorage = Pick<AssetStorage, 'verifyObject' | 'signedUrl'>;

export function voucherReceiptConfig(voucher: Pick<Voucher, 'issuedAt' | 'amount'>, now = new Date()): ReceiptConfig {
  const { today, maxUploadBytes, allowedUploadTypes } = applicationSettings(now);
  return { today, maxUploadBytes, allowedUploadTypes, issuedOn: portalDate(voucher.issuedAt), voucherAmount: voucher.amount };
}

const alreadySubmitted = () => new RouteError(409, 'RECEIPT_ALREADY_SUBMITTED', 'A receipt has already been submitted for this voucher.');
const duplicateReference = () => new RouteError(409, 'DUPLICATE_TRANSACTION_REFERENCE',
  'This transaction reference is already used on another voucher.', undefined, {
    fields: [{ path: 'transactionRef', message: 'Enter the unique reference shown on your receipt.' }],
  });

function isDuplicateReference(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  if ('constraint' in error && error.constraint === 'vouchers_transaction_ref_idx') return true;
  return error instanceof Error && error.cause !== error && isDuplicateReference(error.cause);
}

export async function receiptDetails(voucher: Voucher, storage: Pick<ReceiptStorage, 'signedUrl'>) {
  const { receiptKey, receiptContentType, receiptFilename, storageLegacy, transactionRef, paidAmount, paidOn, paymentChannel, receiptSubmittedAt } = voucher;
  if (!receiptKey || !receiptContentType || !transactionRef || paidAmount === null ||
      !paidOn || !paymentChannel || !receiptSubmittedAt) return null;
  return {
    transactionRef, paidAmount, paidOn, paymentChannel, receiptSubmittedAt, storageLegacy,
    contentType: contentTypeSchema.parse(receiptContentType),
    viewUrl: storageLegacy ? undefined : await storage.signedUrl(receiptKey, { filename: receiptFilename ?? undefined }),
  };
}


export function createVoucherService(db: Database | Transaction, storage: ReceiptStorage, clock = () => new Date()) {
  async function getOwned(userId: string) {
    const [row] = await db.select({
      voucher: vouchers, id: applications.id, fullName: applications.fullName,
      fatherName: applications.fatherName, cnic: applications.cnic, data: applications.data,
    }).from(vouchers).innerJoin(applications, and(
      eq(vouchers.applicationId, applications.id), eq(vouchers.userId, applications.userId),
    )).where(and(eq(vouchers.userId, userId), eq(applications.status, 'submitted')));
    return row;
  }


  return {
    async getMine(userId: string, includeReceipt = true, includeTechnical = false) {
      const row = await getOwned(userId);
      if (!row) return null;
      const now = clock();
      const mobile = valueAtPath(row.data, 'personal.mobile');
      const view = buildVoucherView(row.voucher, { ...row, mobile: typeof mobile === 'string' ? mobile : null, postLicenceStreams: row.data.postLicenceStreams }, now);
      const technicalQualification = includeTechnical ? readTechnicalQualification(row.data.technical) : undefined;
      let technicalCertificate: { filename: string; url?: string; storageLegacy: boolean } | undefined;
      if (technicalQualification && technicalQualification.qualification !== 'None') {
        const [document] = await db.select().from(applicationDocuments).where(and(
          eq(applicationDocuments.applicationId, row.id), eq(applicationDocuments.fieldPath, 'technical.certificate'),
        ));
        if (document) {
          const file = toFileRef(document);
          technicalCertificate = { filename: file.originalFilename, storageLegacy: document.storageLegacy,
            url: document.storageLegacy ? undefined : await storage.signedUrl(file.key, { filename: file.originalFilename }) };
        }
      }
      return {
        view, rejectionReason: candidateRejectionReason(row.voucher.status, row.voucher.rejectionReason), selectedPostKeys: row.voucher.posts, technicalQualification, technicalCertificate,
        receiptConfig: voucherReceiptConfig(row.voucher, now),
        receipt: includeReceipt ? await receiptDetails(row.voucher, storage) : null,
      };
    },

    async dashboard(userId: string) {
      const [row] = await db.select({
        applicationStatus: applications.status, lastSavedAt: applications.lastSavedAt, submittedAt: applications.submittedAt,
        voucher: { number: vouchers.voucherNo, amount: vouchers.amount, status: vouchers.status, posts: vouchers.posts, rejectionReason: vouchers.rejectionReason },
      }).from(applications).leftJoin(vouchers, and(
        eq(vouchers.applicationId, applications.id), eq(vouchers.userId, applications.userId),
      )).where(eq(applications.userId, userId));
      return row ?? null;
    },

    async submitReceipt(userId: string, input: unknown) {
      const row = await getOwned(userId);
      if (!row) throw new RouteError(404, 'VOUCHER_NOT_FOUND', 'No issued voucher was found.');
      if (row.voucher.status !== 'pending') throw alreadySubmitted();
      const parsed = receiptSchema(voucherReceiptConfig(row.voucher, clock())).extend({ receipt: fileIdentitySchema }).safeParse(input);
      if (!parsed.success) throw new RouteError(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', undefined, {
        fields: parsed.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
      });
      const { receipt, transactionRef, paidAmount, paidOn, paymentChannel } = parsed.data;
      const file = await storage.verifyObject(receipt.key, userId, 'receipt');
      try {
        const [saved] = await db.update(vouchers).set({
          status: 'unverified', receiptKey: file.key, receiptContentType: file.contentType,
          receiptFilename: receipt.originalFilename, receiptBytes: file.bytes,
          transactionRef, paidAmount, paidOn, paymentChannel, receiptSubmittedAt: clock(),
        }).where(and(eq(vouchers.id, row.voucher.id), eq(vouchers.userId, userId), eq(vouchers.status, 'pending')))
          .returning({ status: vouchers.status });
        if (!saved) throw alreadySubmitted();
        return saved;
      } catch (error) {
        if (isDuplicateReference(error)) throw duplicateReference();
        throw error;
      }
    },
  };
}

export async function voucherService() {
  const { db } = await import('../db/client');
  return createVoucherService(db, r2);
}
