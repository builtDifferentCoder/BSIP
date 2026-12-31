import { PgDialect } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/neon-serverless';
import * as schema from '../db/schema';
import { expect, it, vi } from 'vitest';
import { buildReports, csvCell, downloadQuery, reportCsv, reportFilters, reportScope, type Filters } from '@/features/admin/reports';
import { reportConditions, reportQuery } from './reports';

vi.mock('server-only', () => ({}));

it('projects only the last four digits for the screen and omits identity fields from the summary', () => {
  const db = drizzle.mock({ schema });
  const scope = reportScope({});
  const screen = reportQuery(db, scope, 'screen').toSQL().sql;
  expect(screen).toContain('right(regexp_replace(');
  expect(screen).toContain("'g'), 4)");
  const summary = reportQuery(db, scope, 'categories').toSQL().sql;
  expect(summary).not.toMatch(/cnic|mobile|full_name/);
  expect(reportQuery(db, scope, 'centres').toSQL().sql).not.toMatch(/cnic|mobile|full_name/);
  const csv = reportQuery(db, scope, 'multiple-posts').toSQL().sql;
  expect(csv).toContain('"cnic"');
  expect(csv).not.toContain('right(');
});

type Row = Parameters<typeof buildReports>[0][number];
const base: Row = {
  name: '', cnic: null, mobile: null, fee: 10, submittedAt: new Date(0), status: 'verified',
  posts: ['tech-supt', 'tech-sup-ops'], streams: null, centre: 'A',
};

function reports(rows: Row[], filters: Filters = {}) {
  return buildReports(rows, reportScope(filters));
}

it('counts distinct submissions and verified vouchers per centre, excluding drafts', () => {
  const data = reports([base, { ...base, status: 'rejected' }, { ...base, submittedAt: null, status: null },
    { ...base, centre: 'B', posts: ['tech-asst-ops'], streams: { 'tech-asst-ops': ['B1', 'B2'] } }]);
  expect(data.summary.headers.slice(0, 5)).toEqual(['Test city', 'Test Center', 'Submitted (verified)', 'B1', 'B2']);
  expect(data.summary.rows.find(row => row[0] === 'A')?.slice(0, 5)).toEqual(['A', 'Unmapped', '2 (1)', 2, 0]);
  expect(data.summary.rows.find(row => row[0] === 'B')?.slice(0, 5)).toEqual(['B', 'Unmapped', '1 (1)', 1, 1]);
  expect(data.summary.rows.at(-1)?.slice(0, 5)).toEqual(['Total', '', '3 (2)', 3, 1]);
  expect(reportCsv(data, 'centres').csv).toContain('"Total","","3 (2)","3","1"');
});

it('groups cities in sheet order with blank category subtotals and a single grand total', () => {
  const data = reports(['rawalpindi', 'islamabad', 'abbottabad', 'quetta', 'dera-ghazi-khan', 'sukkur']
    .map((centre, i) => ({ ...base, centre, status: i === 0 ? 'pending' : 'verified' })), { category: 'B1' });
  const { rows } = data.summary;
  expect(rows.slice(0, 4)).toEqual([
    ['Abbottabad', 'Islamabad/Rawalpindi', '1 (1)', 1],
    ['Islamabad', 'Islamabad/Rawalpindi', '1 (1)', 1],
    ['Rawalpindi', 'Islamabad/Rawalpindi', '1 (0)', 1],
    ['Total', '', '3 (2)', ''],
  ]);
  expect(rows).toContainEqual(['Quetta', 'Karachi', '1 (1)', 1]);
  expect(rows).toContainEqual(['Dera Ghazi Khan', 'Peshwar', '1 (1)', 1]);
  expect(rows).toContainEqual(['Sukkur', 'Sukkar', '1 (1)', 1]);
  expect(rows.at(-1)).toEqual(['Total', '', '6 (5)', 6]);
  const { csv, rowCount } = reportCsv(data, 'centres');
  expect(csv).toContain('"Test Center Wise Candidate Information",,,\r\n"Test city","Test Center","Submitted (verified)","B1"');
  expect(rowCount).toBe(rows.length);
});

it('limits summary columns and centre totals to selected categories and posts', () => {
  const data = reports([base, { ...base, posts: ['tech-sup-fdr'], status: 'pending' }],
    { category: 'B2', post: 'tech-sup-fdr' });
  expect(data.summary.headers).toEqual(['Test city', 'Test Center', 'Submitted (verified)', 'B2']);
  expect(data.summary.rows.at(-1)).toEqual(['Total', '', '1 (0)', 1]);
  expect(reports([]).summary.rows.every(row => row[2] === '0 (0)')).toBe(true);
});

it('keeps unresolved streams visible without inventing a fee', () => {
  const data = reports([{ ...base, posts: ['tech-asst-ops'], streams: null }]);
  expect(data.categories[0]).toMatchObject({ category: 'Stream not selected', collected: 0 });
});

it('keeps zero totals and CSV headers without matches', () => {
  const data = reports([]);
  expect(data.categories).toEqual([]);
  expect(data.total).toMatchObject({ submitted: 0, paid: 0, rejected: 0, collected: 0 });
  expect(reportCsv(data, 'multiple-posts').rowCount).toBe(0);
  expect(reportCsv(data, 'categories').rowCount).toBe(1);
});

it('groups by centre and fee category, sharing B1 fees and counting each application once overall', () => {
  const data = reports([base, { ...base, status: 'rejected' }, { ...base, status: 'unverified' },
    { ...base, submittedAt: null, status: null },
    { ...base, centre: 'B', posts: ['tech-asst-ops'], streams: { 'tech-asst-ops': ['B1', 'B2'] } }]);
  expect(data.categories).toEqual([
    { category: 'B1', centre: 'A', submitted: 3, paid: 1, rejected: 1, collected: 10 },
    { category: 'B1', centre: 'B', submitted: 1, paid: 1, rejected: 0, collected: 10 },
    { category: 'B2', centre: 'B', submitted: 1, paid: 1, rejected: 0, collected: 10 },
  ]);
  expect(data.total).toMatchObject({ submitted: 4, paid: 2, rejected: 1, collected: 30 });
  expect(data.candidates).toHaveLength(4);
});

it('requires two distinct matching posts, including drafts and excluding duplicate keys', () => {
  const mixed: Row = { ...base, posts: ['tech-sup-ats', 'driver'], submittedAt: null, status: null };
  const data = reports([{ ...base, posts: ['driver'] }, { ...base, posts: ['driver', 'driver'] }, mixed]);
  expect(data.candidates).toHaveLength(1);
  expect(data.candidates[0]).toMatchObject({ postCount: 2, submission: 'Draft', fee: 20 });
  expect(reportCsv(data, 'multiple-posts').csv).toContain('ATS | ');
  expect(reports([mixed], { technical: '1' }).candidates).toHaveLength(0);
  expect(reports([mixed], { multiple: '1', nontechnical: '1' }).categories).toHaveLength(0);
  expect(reports([mixed], { nontechnical: '1' }).categories.map(row => row.category)).toEqual(['Driver']);
});

it('filters actual streams and counts only selected fees without losing candidate context', () => {
  const row: Row = { ...base, posts: ['tech-asst-ops', 'driver'], streams: { 'tech-asst-ops': ['B1', 'B2'] } };
  const data = reports([row, base], { category: 'B2', multiple: '1' });
  expect(data.categories.map(group => group.category)).toEqual(['B2']);
  expect(data.total.collected).toBe(10);
  expect(data.candidates).toHaveLength(1);
  expect(data.candidates[0]).toMatchObject({ postCount: 2, fee: 30 });
  expect(reportCsv(data, 'categories').csv).not.toContain('B1');
  expect(reports([row], { category: 'B1,B2' }).total.collected).toBe(20);
  expect(reports([{ ...row, streams: { 'tech-asst-ops': ['B1'] } }], { category: 'B2' }).total.paid).toBe(0);
});

it('requires a selected post to match the selected category and binds only allowed keys', () => {
  const row: Row = { ...base, posts: ['tech-sup-ats', 'driver'] };
  expect(reports([row], { post: 'driver', category: 'ATS' }).candidates).toHaveLength(0);
  const data = reports([row], { post: 'tech-sup-ats', category: 'ATS' });
  expect(data.categories.map(group => group.category)).toEqual(['ATS']);
  expect(data.candidates[0].postCount).toBe(2);
  const filters = reportFilters.parse({ post: 'driver,udc', category: 'Driver,UDC' });
  expect(new PgDialect().sqlToQuery(reportConditions(reportScope(filters))!).params).toEqual(['udc', 'driver']);
  expect(downloadQuery.safeParse({ report: 'categories', category: 'B1,B1' }).success).toBe(false);
  expect(reportFilters.safeParse({ post: 'driver,unknown' }).success).toBe(false);
  expect(reportFilters.safeParse({ category: 'B3' }).success).toBe(false);
});

it('validates flags and combines bound status and post predicates', () => {
  expect(reportFilters.safeParse({ paid: 'true' }).success).toBe(false);
  expect(reportFilters.safeParse({ paid: ['1', '1'] }).success).toBe(false);
  expect(downloadQuery.safeParse({ report: 'categories', where: 'invalid' }).success).toBe(false);
  const scope = reportScope({ multiple: '1', paid: '1', unpaid: '1', submitted: '1', rejected: '1', technical: '1' });
  const query = new PgDialect().sqlToQuery(reportConditions(scope)!);
  expect(query.sql).toContain('"submitted_at" is not null');
  expect(query.sql).toContain('is distinct from');
  expect(query.sql).toContain('cardinality');
  expect(query.params.slice(0, 3)).toEqual(['verified', 'verified', 'rejected']);
  expect(query.params).toContain('medical-asst');
  expect(query.params).not.toContain('driver');
  expect(reportScope({ technical: '1', nontechnical: '1' }).keys).toEqual([]);
});

it('quotes commas, quotes, line breaks and Urdu and neutralises spreadsheet formulas', () => {
  expect(csvCell('الف, "ب"\nج')).toBe('"الف, ""ب""\nج"');
  for (const formula of ['=1+1', ' +1', '-1', '@x', '\tx']) {
    expect(csvCell(formula)).toBe('"\'' + formula + '"');
  }
});
