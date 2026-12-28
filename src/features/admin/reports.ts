import { z } from 'zod';
import { postFor, postKeys, technicalPost, type PostKey } from '@/features/application/data/posts';
import type { PostLicenceStreams } from '@/features/application/data/post-streams';
import { feeBreakdown } from '@/features/application/logic/fees';
import { totalFee } from '@/features/application/logic/derive';
import { testCentreLabel } from '@/features/application/test-centers';
import type { Voucher } from '@/server/db/schema';

const checked = z.literal('1').optional();
export const reportFilters = z.strictObject({
  multiple: checked, submitted: checked, paid: checked, unpaid: checked,
  rejected: checked, technical: checked, nontechnical: checked,
});
export type Filters = z.infer<typeof reportFilters>;
export const downloadQuery = reportFilters.extend({ report: z.enum(['categories', 'multiple-posts']) });

export function reportScope(filters: Filters) {
  return {
    submitted: Boolean(filters.submitted),
    paid: Boolean(filters.paid),
    unpaid: Boolean(filters.unpaid),
    rejected: Boolean(filters.rejected),
    minimumPosts: filters.multiple ? 2 : 1,
    keys: postKeys.filter(key => (!filters.technical || technicalPost(key)) &&
      (!filters.nontechnical || !technicalPost(key))),
  };
}

type ApplicationRow = {
  posts: PostKey[] | null;
  streams: PostLicenceStreams | null;
  centre: string | null;
  fee: number;
  submittedAt: Date | null;
  status: Voucher['status'] | null;
  name: string;
  mobile: string | null;
  cnic: string | null;
};

function counts() {
  return { submitted: 0, paid: 0, rejected: 0, collected: 0 };
}

function count(target: ReturnType<typeof counts>, row: ApplicationRow, amount: number) {
  if (row.submittedAt) target.submitted++;
  if (row.status === 'verified') {
    target.paid++;
    target.collected += amount;
  }
  if (row.status === 'rejected') target.rejected++;
}

export function buildReports(rows: ApplicationRow[], scope: ReturnType<typeof reportScope>) {
  const groups = new Map<string, ReturnType<typeof counts> & { category: string; centre: string }>();
  const total = { category: 'Total', centre: '', ...counts() };
  const candidates = [];
  for (const row of rows) {
    const selected = scope.keys.filter(key => row.posts?.includes(key));
    if (selected.length < scope.minimumPosts) continue;
    const streams = row.streams ?? undefined;
    const centre = testCentreLabel(row.centre || 'Not selected');
    const lines = feeBreakdown(selected, row.fee, streams);
    const fee = totalFee(selected, row.fee, streams);
    // A single application may contribute to several categories, but only once to the total.
    count(total, row, fee);
    const missingStream = selected.some(key => !lines.some(line => line.posts.includes(key)));
    const entries = missingStream ? [...lines, { category: 'Stream not selected', fee: 0 }] : lines;
    for (const line of entries) {
      const key = JSON.stringify([line.category, centre]);
      const group = groups.get(key) ?? { category: line.category, centre, ...counts() };
      count(group, row, line.fee);
      groups.set(key, group);
    }
    if (selected.length < 2) continue;
    const labels = selected.map(key => {
      const categories = lines.filter(line => line.posts.includes(key)).map(line => line.category);
      const post = postFor(key);
      return post.label + (post.licCat ? ' — ' + (categories.join(', ') || 'Stream not selected') : '');
    });
    candidates.push({
      cnic: row.cnic ?? '', name: row.name, mobile: row.mobile ?? '', posts: labels.join(' | '),
      postCount: selected.length, centre, submission: row.submittedAt ? 'Submitted' : 'Draft',
      voucher: row.status ?? 'Not issued', fee,
    });
  }
  const categories = [...groups.values()].sort((a, b) =>
    a.category.localeCompare(b.category) || a.centre.localeCompare(b.centre));
  return { categories, total, candidates };
}

export const categoryHeaders = ['Category', 'Test centre', 'Submitted', 'Paid', 'Rejected', 'Fee collected'];
export const candidateHeaders = ['CNIC', 'Name', 'Mobile', 'Posts applied', 'Post count', 'Test centre',
  'Submission status', 'Voucher status', 'Fee total'];

export function csvCell(value: string | number) {
  const text = String(value);
  const prefix = /^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" : '';
  return '"' + prefix + text.replaceAll('"', '""') + '"';
}

export function reportCsv(data: ReturnType<typeof buildReports>, report: z.infer<typeof downloadQuery>['report']) {
  const rows = report === 'categories'
    ? [categoryHeaders, ...[...data.categories, data.total].map(row =>
      [row.category, row.centre, row.submitted, row.paid, row.rejected, row.collected])]
    : [candidateHeaders, ...data.candidates.map(row =>
      [row.cnic, row.name, row.mobile, row.posts, row.postCount, row.centre, row.submission, row.voucher, row.fee])];
  return { rowCount: rows.length - 1, csv: '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n' };
}
