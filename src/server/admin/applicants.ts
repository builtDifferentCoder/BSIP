import { compactCnic } from '@/features/application/schema/cnic';
import 'server-only';
import { and, asc, desc, eq, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import { escapeSearch, receiptChecks, type ApplicantQuery } from '@/features/admin/applicants';
import type { ReasonCode } from '@/features/admin/reasons';
import { postLabel } from '@/features/application/data/post-streams';
import { postKeys, type PostKey } from '@/features/application/data/posts';
import { valueAtPath } from '@/features/application/locked-fields';
import { auditLog } from '../admin-auth/audit';
import { toFileRef } from '../application/documents';
import { portalDate } from '../application/settings';
import { RouteError } from '../auth/errors';
import * as r2 from '../storage/r2';
import type { Database, Transaction } from '../db/connection';
import { admins, applications, applicationDocuments, applicationEdits, users, vouchers, type Voucher } from '../db/schema';
import { buildVoucherView, type VoucherCandidate } from '../voucher/build';
import { receiptDetails } from '../voucher/service';
import { applicantStatus, overallApplicantStatus } from './applicant-status';

export const ownedVoucher = and(eq(vouchers.applicationId, applications.id), eq(vouchers.userId, users.id));
export const fullName = sql<string>`coalesce(${applications.fullName}, nullif(${applications.data}#>>'{personal,fullName}', ''), ${users.fullName})`;
export const cnic = sql<string | null>`coalesce(${users.cnic}::text, ${applications.cnic}::text, ${applications.data}#>>'{personal,cnic}')`;
const testCentre = sql<string | null>`coalesce(${applications.testCentre}, ${applications.data}->>'testCenter')`;
const province = sql<string | null>`coalesce(${applications.province}, ${applications.data}#>>'{personal,address,province}')`;
export const posts = sql`coalesce(${applications.posts}, ARRAY(
  SELECT jsonb_array_elements_text(${applications.data}->'posts')
))`.mapWith(applications.posts);
export const mobile = sql<string | null>`${applications.data}#>>'{personal,mobile}'`;
const validPosts = new Set<string>(postKeys);

export function labelledPosts(keys: PostKey[] | null, streams: unknown) {
  return (keys ?? []).filter((key) => validPosts.has(key)).map((key) => ({ key, label: postLabel(key, streams) }));
}

function tabCondition(status: ApplicantQuery['status']) {
  if (status === 'all') return undefined;
  if (status === 'not_submitted') return sql`${applications.status} IS DISTINCT FROM 'submitted'`;
  const voucherStatus = eq(vouchers.status, status);
  return and(eq(applications.status, 'submitted'),
    status === 'pending' ? or(voucherStatus, isNull(vouchers.id)) : voucherStatus);
}

function tabCounts(status: SQL | SQL.Aliased) {
  return {
    all: sql`count(*)`.mapWith(Number).as('all_count'),
    not_submitted: sql`count(*) FILTER (WHERE ${status} = 'not_submitted')`.mapWith(Number).as('draft_count'),
    pending: sql`count(*) FILTER (WHERE ${status} = 'pending')`.mapWith(Number).as('pending_count'),
    unverified: sql`count(*) FILTER (WHERE ${status} = 'unverified')`.mapWith(Number).as('unverified_count'),
    rejected: sql`count(*) FILTER (WHERE ${status} = 'rejected')`.mapWith(Number).as('rejected_count'),
    verified: sql`count(*) FILTER (WHERE ${status} = 'verified')`.mapWith(Number).as('verified_count'),
  };
}

export function applicantListQuery(db: Pick<Database, '$with' | 'select' | 'with'>, query: ApplicantQuery) {
  const search = query.q ? escapeSearch(query.q) : undefined;
  const digits = query.q ? compactCnic(query.q) : '';
  const cnicSearch = /^\d+$/.test(digits) ? escapeSearch(digits) : undefined;
  const hasFilters = Boolean(search || query.post || query.centre || query.province);
  const base = db.$with('matching_applicants').as(db.select({
    userId: sql<string>`${users.id}`.as('applicant_user_id'), email: users.email, registeredAt: users.createdAt,
    fullName: fullName.as('applicant_full_name'), cnic: cnic.as('cnic'), posts: posts.as('applicant_posts'),
    postLicenceStreams: sql<unknown>`${applications.data}->'postLicenceStreams'`.as('post_licence_streams'),
    applicationId: sql<string | null>`${applications.id}`.as('applicant_application_id'), fatherName: applications.fatherName, mobile: mobile.as('mobile'),
    testCentre: testCentre.as('test_centre'), province: province.as('province'), submittedAt: applications.submittedAt,
    voucherId: sql<string | null>`${vouchers.id}`.as('voucher_id'), voucherNo: vouchers.voucherNo, amount: vouchers.amount,
    rejectionReason: vouchers.rejectionReason,
    receiptSubmittedAt: vouchers.receiptSubmittedAt, voucherStatus: applicantStatus.as('voucher_status'),
  }).from(users).leftJoin(applications, eq(applications.userId, users.id))
    .leftJoin(vouchers, ownedVoucher).where(and(
      search ? or(ilike(fullName, search), ilike(users.email, search), cnicSearch ? or(ilike(sql`${users.cnic}::text`, cnicSearch),
          ilike(sql`regexp_replace(coalesce(${applications.cnic}::text, ${applications.data}#>>'{personal,cnic}'), '[[:space:]-]', '', 'g')`, cnicSearch)) : undefined,
        ilike(vouchers.voucherNo, search), ilike(sql`${applications.id}::text`, search)) : undefined,
      query.post ? sql`${posts} @> ARRAY[${query.post}]::text[]` : undefined,
      query.centre ? eq(testCentre, query.centre) : undefined,
      query.province ? eq(province, query.province) : undefined,
      hasFilters ? undefined : tabCondition(query.status),
    )));
  const countQuery = hasFilters ? db.select(tabCounts(base.voucherStatus)).from(base)
    : db.select({
      all: sql`registered`.mapWith(Number).as('all_count'),
      not_submitted: sql`registered - submitted`.mapWith(Number).as('draft_count'),
      pending: sql`submitted - unverified - verified - rejected`.mapWith(Number).as('pending_count'),
      unverified: sql`unverified`.mapWith(Number).as('unverified_count'),
      rejected: sql`rejected`.mapWith(Number).as('rejected_count'),
      verified: sql`verified`.mapWith(Number).as('verified_count'),
    }).from(sql`(${overallApplicantStatus}) AS overall_counts`);
  const counts = db.$with('applicant_counts').as(countQuery);
  const sort = query.sort === 'oldest_receipt' ? asc(base.receiptSubmittedAt)
    : query.sort === 'name' ? asc(base.fullName) : desc(base.registeredAt);
  const page = db.$with('applicant_page').as(db.select().from(base)
    .where(hasFilters && query.status !== 'all' ? eq(base.voucherStatus, query.status) : undefined)
    .orderBy(sort, asc(base.userId)).limit(query.pageSize).offset((query.page - 1) * query.pageSize));

  const tiles = query.view === 'tiles';
  const pageSort = query.sort === 'oldest_receipt' ? asc(page.receiptSubmittedAt)
    : query.sort === 'name' ? asc(page.fullName) : desc(page.registeredAt);
  return db.with(base, counts, page).select({
    counts: {
      all: counts.all, not_submitted: counts.not_submitted, pending: counts.pending,
      unverified: counts.unverified, verified: counts.verified, rejected: counts.rejected,
    },
    row: {
      userId: page.userId, email: page.email, registeredAt: page.registeredAt, fullName: page.fullName,
      cnic: page.cnic, posts: page.posts, postLicenceStreams: page.postLicenceStreams, applicationId: page.applicationId, fatherName: page.fatherName,
      mobile: page.mobile, testCentre: page.testCentre, province: page.province, submittedAt: page.submittedAt,
      voucherId: page.voucherId, voucherNo: page.voucherNo, amount: page.amount,
      rejectionReason: page.rejectionReason,
      voucherStatus: page.voucherStatus, receiptSubmittedAt: page.receiptSubmittedAt,
    },
    voucher: vouchers, verifiedByName: admins.fullName,
  })
    .from(counts).leftJoin(page, sql`true`)
    .leftJoin(vouchers, tiles ? eq(vouchers.id, page.voucherId) : sql`false`)
    .leftJoin(admins, eq(admins.id, vouchers.verifiedBy))
    .orderBy(pageSort, asc(page.userId));
}

export async function adminReceipt(voucher: Voucher) {
  const receipt = await receiptDetails(voucher, r2);
  if (!receipt) return null;
  return {
    ...receipt,
    receiptSubmittedAt: receipt.receiptSubmittedAt.toISOString(),
    previewUrl: receipt.contentType === 'application/pdf' ? undefined : receipt.viewUrl,
    pdfUrl: receipt.contentType === 'application/pdf' ? receipt.viewUrl : undefined,
  };
}

async function verification(voucher: Voucher, candidate: VoucherCandidate, verifiedByName: string | null) {
  const receipt = await adminReceipt(voucher);
  return {
    id: voucher.id, view: buildVoucherView(voucher, candidate), amount: voucher.amount,
    verifiedAt: voucher.verifiedAt?.toISOString() ?? null, verifiedByName,
    rejectionReason: voucher.rejectionReason,
    receipt: receipt ? {
      ...receipt,
      checks: receiptChecks({
        amount: voucher.amount, paidAmount: receipt.paidAmount, issueDate: portalDate(voucher.issuedAt), paidOn: receipt.paidOn,
        uploadedAt: Date.parse(receipt.receiptSubmittedAt), now: Date.now(), uniqueReference: true,
      }),
    } : null,
  };
}

export async function listApplicants(db: Database | Transaction, query: ApplicantQuery) {
  const result = await applicantListQuery(db, query);
  const counts = result[0].counts;
  const total = counts[query.status];
  const rows = await Promise.all(result.filter(({ row }) => row?.userId).map(async ({ row, voucher, verifiedByName }) => {
    if (!row?.userId) throw new Error('Missing applicant account.');
    const { applicationId, fatherName, mobile: phone, postLicenceStreams, ...summary } = row;
    return {
      ...summary, posts: labelledPosts(row.posts, postLicenceStreams), registeredAt: row.registeredAt.toISOString(),
      submittedAt: row.submittedAt?.toISOString() ?? null, receiptSubmittedAt: row.receiptSubmittedAt?.toISOString() ?? null,
      verification: voucher && applicationId ? await verification(voucher, {
        id: applicationId, fullName: row.fullName, fatherName, cnic: row.cnic, mobile: phone, postLicenceStreams,
      }, verifiedByName) : null,
    };
  }));
  return { rows, counts, total, pages: Math.max(1, Math.ceil(total / query.pageSize)), page: query.page, pageSize: query.pageSize };
}

export async function applicantDetails(db: Database | Transaction, userId: string, adminId: string, ip: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx.select({
      account: { id: users.id, email: users.email, fullName: users.fullName, registeredAt: users.createdAt },
      application: applications, voucher: vouchers, verifiedByName: admins.fullName, status: applicantStatus,
      displayName: fullName, cnic,
    }).from(users).leftJoin(applications, eq(applications.userId, users.id))
      .leftJoin(vouchers, ownedVoucher).leftJoin(admins, eq(admins.id, vouchers.verifiedBy)).where(eq(users.id, userId));
    if (!row) throw new RouteError(404, 'APPLICANT_NOT_FOUND', 'This applicant could not be found.');
    const application = row.application;
    const documents = application ? await tx.select().from(applicationDocuments)
      .where(eq(applicationDocuments.applicationId, application.id))
      .orderBy(applicationDocuments.fieldPath, applicationDocuments.position) : [];
    const edits = application ? await tx.select().from(applicationEdits)
      .where(eq(applicationEdits.applicationId, application.id)).orderBy(desc(applicationEdits.createdAt)) : [];
    const phone = valueAtPath(application?.data, 'personal.mobile');
    const payment = application && row.voucher ? await verification(row.voucher, {
      id: application.id, fullName: row.displayName, fatherName: application.fatherName, cnic: row.cnic,
      mobile: typeof phone === 'string' ? phone : null, postLicenceStreams: application.data.postLicenceStreams,
    }, row.verifiedByName) : null;
    await auditLog(tx, adminId, 'applicant.view', { type: 'applicant', id: userId }, {}, ip);
    return {
      account: { ...row.account, registeredAt: row.account.registeredAt.toISOString() },
      status: row.status, displayName: row.displayName, cnic: row.cnic,
      application: application ? {
        id: application.id, status: application.status, data: application.data, submittedAt: application.submittedAt?.toISOString(),
        lastSavedAt: application.lastSavedAt?.toISOString(), fee: application.feeTotal, version: application.version,
      } : null,
      documents: await Promise.all(documents.map(async (document) => {
        const file = toFileRef(document);
        return {
          path: document.fieldPath, position: document.position, contentType: file.contentType,
          filename: file.originalFilename, storageLegacy: document.storageLegacy,
          url: document.storageLegacy ? undefined : await r2.signedUrl(file.key, { filename: file.originalFilename }),
        };
      })),
      edits: edits.map((edit) => ({
        id: edit.id, changedPaths: edit.changedPaths, before: edit.before, after: edit.after,
        createdAt: edit.createdAt.toISOString(),
      })),
      payment,
    };
  });
}

type VoucherDecision =
  | { action: 'voucher.verify' }
  | { action: 'voucher.reject'; reasonCode: ReasonCode; rejectionReason: string }
  | { action: 'voucher.verify_rejected' };

export async function reviewVoucher(
  db: Database | Transaction, id: string, adminId: string, ip: string, decision: VoucherDecision,
) {
  const expectedStatus = decision.action === 'voucher.verify_rejected' ? 'rejected' : 'unverified';
  const changes = decision.action === 'voucher.reject'
    ? { status: 'rejected' as const, rejectionReason: decision.rejectionReason }
    : { status: 'verified' as const, verifiedBy: adminId, verifiedAt: sql`now()` };
  return db.transaction(async (tx) => {
    const [voucher] = await tx.update(vouchers).set(changes)
      .where(and(eq(vouchers.id, id), eq(vouchers.status, expectedStatus))).returning();
    if (!voucher) {
      throw expectedStatus === 'rejected'
        ? new RouteError(409, 'VOUCHER_STATE_CONFLICT', 'This voucher is no longer rejected.')
        : new RouteError(409, 'NOT_AWAITING_VERIFICATION', 'This voucher is not waiting for verification');
    }
    const meta = decision.action === 'voucher.reject'
      ? { voucherNo: voucher.voucherNo, reasonCode: decision.reasonCode, rejectionReason: voucher.rejectionReason }
      : { voucherNo: voucher.voucherNo };
    await auditLog(tx, adminId, decision.action, { type: 'voucher', id }, meta, ip);
    const { receiptKey: _asset, ...verified } = voucher;
    void _asset;
    return verified;
  });
}

export async function adminVoucher(db: Database, id: string) {
  const [row] = await db.select({
    voucher: vouchers, id: applications.id, fullName: applications.fullName, fatherName: applications.fatherName,
    postLicenceStreams: sql<unknown>`${applications.data}->'postLicenceStreams'`,
    cnic: applications.cnic, mobile: sql<string | null>`${applications.data}#>>'{personal,mobile}'`,
  }).from(vouchers).innerJoin(applications, eq(applications.id, vouchers.applicationId)).where(eq(vouchers.id, id));
  if (!row) throw new RouteError(404, 'VOUCHER_NOT_FOUND', 'No issued voucher was found.');
  return row;
}

export type ApplicantList = Awaited<ReturnType<typeof listApplicants>>;
export type ApplicantDetail = Awaited<ReturnType<typeof applicantDetails>>;
export type VerificationView = Awaited<ReturnType<typeof verification>>;
