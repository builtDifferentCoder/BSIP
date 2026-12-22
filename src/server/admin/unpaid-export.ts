import 'server-only';
import { PassThrough } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import ExcelJS from 'exceljs';
import { and, asc, eq, sql } from 'drizzle-orm';
import { formatCnic } from '@/features/application/schema/cnic';
import { formatMobile } from '@/features/application/schema/common';
import type { Database } from '../db/connection';
import { applications, users, vouchers } from '../db/schema';
import { cnic, fullName, labelledPosts, mobile, ownedVoucher, posts } from './applicants';

/** Submitted applicants whose voucher is still pending, so no payment receipt has been uploaded. */
export async function unpaidApplicants(db: Pick<Database, 'select'>) {
  return db.select({
    fullName, cnic, posts, voucherNo: vouchers.voucherNo, amount: vouchers.amount, submittedAt: applications.submittedAt,
    mobile: sql<string | null>`coalesce(nullif(btrim(${mobile}), ''), ${users.mobile})`,
    postLicenceStreams: sql<unknown>`${applications.data}->'postLicenceStreams'`,
  }).from(applications).innerJoin(users, eq(users.id, applications.userId)).innerJoin(vouchers, ownedVoucher)
    .where(and(eq(applications.status, 'submitted'), eq(vouchers.status, 'pending')))
    .orderBy(asc(applications.submittedAt), asc(applications.id));
}

type UnpaidApplicant = Awaited<ReturnType<typeof unpaidApplicants>>[number];

/** Excel has no time zones, so store the Asia/Karachi (UTC+5, no DST) wall-clock time. */
function excelPortalTime(date: Date) {
  return new Date(date.getTime() + 5 * 60 * 60 * 1000);
}

/** The streaming writer discards each row once written, which keeps memory flat for large exports. */
export async function renderUnpaidWorkbook(rows: UnpaidApplicant[]) {
  const output = new PassThrough();
  const content = buffer(output);
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: output, useStyles: true });
  const sheet = workbook.addWorksheet('Unpaid applicants', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = [
    { header: 'S.No', width: 8 },
    { header: 'Name', width: 30 },
    { header: 'Mobile Number', width: 16, style: { numFmt: '@' } },
    { header: 'CNIC', width: 18, style: { numFmt: '@' } },
    { header: 'Voucher No', width: 24 },
    { header: 'Amount (Rs)', width: 14, style: { numFmt: '#,##0' } },
    { header: 'Posts', width: 60 },
    { header: 'Submitted On (PKT)', width: 21, style: { numFmt: 'dd-mmm-yyyy hh:mm' } },
  ];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: sheet.columns.length } };
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.commit();
  rows.forEach((row, index) => sheet.addRow([
    index + 1, row.fullName, formatMobile(row.mobile), formatCnic(row.cnic), row.voucherNo, row.amount,
    labelledPosts(row.posts, row.postLicenceStreams).map(({ label }) => label).join('; '),
    row.submittedAt && excelPortalTime(row.submittedAt),
  ]).commit());
  sheet.commit();
  await workbook.commit();
  return content;
}
