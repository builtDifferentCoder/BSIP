import { z } from 'zod';
import { postFor, postKeys, technicalPost, type PostKey } from '@/features/application/data/posts';
import type { PostLicenceStreams } from '@/features/application/data/post-streams';
import { feeBreakdown, feeCategories } from '@/features/application/logic/fees';
import { totalFee } from '@/features/application/logic/derive';
import { testCentreLabel, testCentres } from '@/features/application/test-centers';
import { formatCnic } from '@/features/application/schema/cnic';
import { formatMobile } from '@/features/application/schema/common';
import type { Voucher } from '@/server/db/schema';

const checked = z.literal('1').optional();
function selections(allowed: readonly string[]) {
  return z.string().max(allowed.join(',').length).refine(value => {
    const items = value.split(',');
    return items.length === new Set(items).size && items.every(item => allowed.includes(item));
  }).optional();
}
export const reportFilters = z.strictObject({
  multiple: checked, submitted: checked, paid: checked, unpaid: checked,
  rejected: checked, technical: checked, nontechnical: checked,
  category: selections(feeCategories), post: selections(postKeys),
});
export type Filters = z.infer<typeof reportFilters>;
export const downloadQuery = reportFilters.extend({ report: z.enum(['centres', 'categories', 'multiple-posts']) });
export type ReportName = z.infer<typeof downloadQuery>['report'];
export const templateSheets = ['verified-candidates', 'verified-centres', 'submitted-candidates',
  'submitted-centres', 'verified-contacts', 'submitted-contacts'] as const;
export const templateQuery = reportFilters.extend({
  file: z.enum(['workbook', ...templateSheets]),
  format: z.enum(['xlsx', 'csv']),
  layout: z.enum(['full', 'compact', 'posts']).optional(),
}).refine(({ file, format, layout }) => file === 'workbook' ? format === 'xlsx' && !layout :
  !layout || file.endsWith('-candidates'));
export type TemplateFile = z.infer<typeof templateQuery>['file'];
export type CandidateLayout = NonNullable<z.infer<typeof templateQuery>['layout']>;

export function reportScope(filters: Filters) {
  const categories = filters.category?.split(',');
  const posts = filters.post?.split(',');
  const keys = postKeys.filter(key => (!filters.technical || technicalPost(key)) &&
    (!filters.nontechnical || !technicalPost(key)));
  return {
    submitted: Boolean(filters.submitted),
    paid: Boolean(filters.paid),
    unpaid: Boolean(filters.unpaid),
    rejected: Boolean(filters.rejected),
    minimumPosts: filters.multiple ? 2 : 1,
    categories, keys, matchingKeys: keys.filter(key => !posts || posts.includes(key)),
  };
}

export type ApplicationRow = {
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

function centreCounts(centre: string) {
  return { centre, submitted: 0, verified: 0, categories: new Map<string, number>() };
}

// Report labels and ordering follow the supplied centre sheet, independent of the application catalogue.
export const centreGroups = [
  ['Islamabad/Rawalpindi', ['Abbottabad', 'Islamabad', 'Rawalpindi']],
  ['Karachi', ['Hyderabad', 'Karachi', 'Mirpur Khas', 'Quetta']],
  ['Lahore', ['Faisalabad', 'Gujranwala', 'Gujrat', 'Lahore', 'Sahiwal', 'Sargodha']],
  ['Multan', ['Bahawalpur', 'Multan']],
  ['Peshwar', ['Bannu', 'Dera Ghazi Khan', 'Dera Ismail Khan', 'Kohat', 'Mardan', 'Peshawar', 'Saidu Sharif (Swat)']],
  ['Sukkar', ['Larkana', 'Nawabshah', 'Sukkur']],
] as const;

export function reportingCentre(city: string) {
  const group = centreGroups.find(([, cities]) => cities.some(label => label === city))?.[0];
  if (group === 'Sukkar') return 'Sukkur';
  if (group === 'Islamabad/Rawalpindi') return 'Islamabad / Rawalpindi';
  return group ?? 'Unmapped';
}

type CityCounts = ReturnType<typeof centreCounts>;

function centreSummary(cities: Map<string, CityCounts>, total: CityCounts, columns: string[]) {
  const remaining = new Map(cities);
  const rows: [string, string, string, ...(string | number)[]][] = [];
  function append(city: CityCounts, centre: string, subtotal = false) {
    rows.push([city.centre, centre, city.submitted + ' (' + city.verified + ')',
      ...columns.map(category => subtotal ? '' : city.categories.get(category) ?? 0)]);
  }
  function group(centre: string, labels: readonly string[]) {
    const subtotal = centreCounts('Total');
    const start = rows.length;
    for (const label of labels) {
      const city = remaining.get(label);
      if (!city) continue;
      remaining.delete(label);
      append(city, centre);
      subtotal.submitted += city.submitted;
      subtotal.verified += city.verified;
    }
    if (rows.length > start) append(subtotal, '', true);
  }
  for (const [centre, labels] of centreGroups) group(centre, labels);
  group('Unmapped', [...remaining.keys()].sort());
  append(total, '');
  return {
    title: 'Test Center Wise Candidate Information',
    headers: ['Test city', 'Test Center', 'Submitted (verified)', ...columns],
    rows,
  };
}

export function matchApplication(row: ApplicationRow, scope: ReturnType<typeof reportScope>) {
  const applied = scope.keys.filter(key => row.posts?.includes(key));
  if (applied.length < scope.minimumPosts) return null;
  const streams = row.streams ?? undefined;
  const allLines = feeBreakdown(applied, row.fee, streams);
  const selected = applied.filter(key => scope.matchingKeys.includes(key) &&
    (!scope.categories || allLines.some(line => scope.categories?.includes(line.category) && line.posts.includes(key))));
  if (!selected.length) return null;
  const centre = testCentreLabel(row.centre || 'Not selected');
  const lines = allLines.filter(line => (!scope.categories || scope.categories.includes(line.category)) &&
    line.posts.some(key => selected.includes(key)));
  return { applied, streams, allLines, selected, centre, lines };
}

export function reportPostLabels({ applied, allLines }: Pick<NonNullable<ReturnType<typeof matchApplication>>, 'applied' | 'allLines'>) {
  return applied.map(key => {
    const categories = allLines.filter(line => line.posts.includes(key)).map(line => line.category);
    const post = postFor(key);
    return post.label + (post.licCat ? ' — ' + (categories.join(', ') || 'Stream not selected') : '');
  });
}

export function buildReports(rows: ApplicationRow[], scope: ReturnType<typeof reportScope>) {
  const centres = new Map(testCentres.map(({ label }) => [label, centreCounts(label)]));
  const centreTotal = centreCounts('Total');
  const groups = new Map<string, ReturnType<typeof counts> & { category: string; centre: string }>();
  const total = { category: 'Total', centre: '', ...counts() };
  const candidates = [];
  for (const row of rows) {
    const match = matchApplication(row, scope);
    if (!match) continue;
    const { applied, streams, selected, centre, lines } = match;
    const fee = lines.reduce((sum, line) => sum + line.fee, 0);
    // A single application may contribute to several categories, but only once to the total.
    count(total, row, fee);
    const missingStream = selected.some(key => !lines.some(line => line.posts.includes(key)));
    const entries = missingStream ? [...lines, { category: 'Stream not selected', fee: 0 }] : lines;
    if (row.submittedAt) {
      const current = centres.get(centre) ?? centreCounts(centre);
      centres.set(centre, current);
      // Each fee category occurs once, even when several posts share it.
      for (const target of [current, centreTotal]) {
        target.submitted++;
        if (row.status === 'verified') target.verified++;
        for (const { category } of entries) {
          target.categories.set(category, (target.categories.get(category) ?? 0) + 1);
        }
      }
    }
    for (const line of entries) {
      const key = JSON.stringify([line.category, centre]);
      const group = groups.get(key) ?? { category: line.category, centre, ...counts() };
      count(group, row, line.fee);
      groups.set(key, group);
    }
    if (applied.length < 2) continue;
    const labels = reportPostLabels(match);
    candidates.push({
      cnic: row.cnic ?? '', name: row.name, mobile: row.mobile ?? '', posts: labels.join(' | '),
      postCount: applied.length, centre, submission: row.submittedAt ? 'Submitted' : 'Draft',
      voucher: row.status ?? 'Not issued', fee: totalFee(applied, row.fee, streams),
    });
  }
  const categories = [...groups.values()].sort((a, b) =>
    a.category.localeCompare(b.category) || a.centre.localeCompare(b.centre));
  const columns: string[] = feeCategories.filter(category => !scope.categories || scope.categories.includes(category));
  if (centreTotal.categories.has('Stream not selected')) columns.push('Stream not selected');
  const summary = centreSummary(centres, centreTotal, columns);
  return { categories, total, candidates, summary };
}

export const categoryHeaders = ['Category', 'Test centre', 'Submitted', 'Paid', 'Rejected', 'Fee collected'];
export const candidateHeaders = ['CNIC', 'Name', 'Mobile', 'Posts applied', 'Post count', 'Test centre',
  'Submission status', 'Voucher status', 'Fee total'];

export function csvCell(value: string | number) {
  const text = String(value);
  const prefix = /^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" : '';
  return '"' + prefix + text.replaceAll('"', '""') + '"';
}

export function reportCsv(data: ReturnType<typeof buildReports>, report: ReportName) {
  const rows = report === 'centres' ? [data.summary.headers, ...data.summary.rows] : report === 'categories'
    ? [categoryHeaders, ...[...data.categories, data.total].map(row =>
      [row.category, row.centre, row.submitted, row.paid, row.rejected, row.collected])]
    : [candidateHeaders, ...data.candidates.map(row =>
      [formatCnic(row.cnic), row.name, formatMobile(row.mobile), row.posts, row.postCount, row.centre, row.submission, row.voucher, row.fee])];
  const title = report === 'centres'
    ? csvCell(data.summary.title) + ','.repeat(data.summary.headers.length - 1) + '\r\n' : '';
  return { rowCount: rows.length - 1, csv: '\uFEFF' + title + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n' };
}
