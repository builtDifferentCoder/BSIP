import ExcelJS from 'exceljs';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { expect, it, vi } from 'vitest';
import { reportScope, templateQuery, templateSheets } from '@/features/admin/reports';
import * as schema from '../db/schema';
import { contactCells, contactHeaders } from './report-contacts';
import { renderReportWorkbook, templateCsv, templatePeople } from './report-workbook';
import { reportQuery } from './reports';

vi.mock('server-only', () => ({}));

type Input = Parameters<typeof templatePeople>[0][number];
const base: Input = {
  name: '=1+1', email: '', mobile: null, cnic: null, voucherNo: null, submittedAt: new Date(0),
  posts: ['tech-supt', 'tech-sup-ops'], streams: null, centre: 'abbottabad', status: 'verified', fee: 10,
};
const inputs: Input[] = [base, { ...base, submittedAt: null },
  { ...base, status: 'pending', centre: 'sukkur', posts: ['driver'] },
  { ...base, status: 'rejected', centre: 'quetta' },
  { ...base, status: 'unverified', centre: 'hyderabad' },
  { ...base, status: null, centre: 'peshawar' }];
const people = templatePeople(inputs, {});

async function open(file: Parameters<typeof renderReportWorkbook>[1]) {
  const { bytes } = await renderReportWorkbook(people, file, 'full');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes.buffer);
  return workbook.worksheets;
}

it('reopens the six template sheets with disjoint groups and distinct category counts', async () => {
  const sheets = await open('workbook');
  expect(sheets.map(sheet => sheet.name)).toEqual(['all verified ', 'test center post  verified',
    'all data submitted but not veri', 'center wise post submitted', 'all verified data for messages',
    'all submitte data for messa (2)']);
  const [verified, counts, submitted, other, messages, remaining] = sheets;
  expect([verified.rowCount, submitted.rowCount, messages.rowCount, remaining.rowCount]).toEqual([2, 5, 2, 5]);
  expect(verified.getCell('A2').type).toBe(ExcelJS.ValueType.String);
  expect(counts.getCell('B6').value).toBe(1);
  expect(counts.getCell('A35').value).toBe('Sukkur');
  expect(counts.getCell('B35').value).toBe('Sukkar');
  expect(other.getCell('K3').value).toBe(1);
  expect(other.getCell('B2').value).toBe(2);
  expect(other.getCell('B6').value).toBe(0);
  expect(messages.columnCount).toBe(36);
  expect(remaining.getRow(1).values).toEqual(messages.getRow(1).values);
});

it('stores readable identifiers, dates and wrapped posts in the saved Excel workbook', async () => {
  const mobile = '03' + '0'.repeat(9);
  const sample = templatePeople([{ ...base, mobile, cnic: '*********0000' }, base], {});
  const { bytes } = await renderReportWorkbook(sample, 'verified-candidates', 'full');
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes.buffer);
  const sheet = book.worksheets[0];
  expect(sheet.getCell('B2').numFmt).toBe('@');
  expect(sheet.getCell('B2').text.replace('-', '') === mobile).toBe(true);
  expect(sheet.getCell('H2').numFmt).toBe('@');
  expect(sheet.getCell('F2').text.split('\n')).toHaveLength(2);
  expect(sheet.getCell('F2').alignment.wrapText).toBe(true);
  expect(sheet.getRow(2).height).toBeGreaterThanOrEqual(42);
  expect(sheet.getCell('K2').numFmt).toBe('#,##0');
  expect(sheet.getCell('L2').numFmt).toBe('dd mmm yyyy');
  expect(sheet.getCell('L2').value).toEqual(new Date(0));
  expect(sheet.getColumn(12).width).toBeGreaterThanOrEqual(20);
  expect(sheet.getCell('A2').fill).not.toEqual(sheet.getCell('A3').fill);
  const csv = templateCsv([{ ...sample[0], cnic: '1'.repeat(13) }], 'verified-candidates', 'full').csv;
  expect(/"03\d{2}-\d{7}"/.test(csv)).toBe(true);
  expect(/"\d{5}-\d{7}-\d"/.test(csv)).toBe(true);
});

it('exports all six individually and validates requested file combinations', async () => {
  for (const file of templateSheets) {
    const sheets = await open(file);
    expect(sheets).toHaveLength(1);
    const { csv, rowCount } = templateCsv(people, file, 'full');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.trimEnd().split('\r\n')).toHaveLength(rowCount + 1);
  }
  expect(templateQuery.safeParse({ file: 'workbook', format: 'csv' }).success).toBe(false);
  expect(templateQuery.safeParse({ file: 'submitted-contacts', format: 'csv', layout: 'posts' }).success).toBe(false);
});

it('applies post and category selections, compact and per-post layouts and escapes formulas', () => {
  expect(templatePeople(inputs, { category: 'Driver' })).toHaveLength(1);
  expect(templatePeople(inputs, { post: 'driver', category: 'B1' })).toHaveLength(0);
  expect(templateCsv(people, 'verified-candidates', 'compact').csv).not.toContain('CNIC');
  expect(templateCsv(people, 'verified-candidates', 'posts').rowCount).toBe(2);
  expect(templateCsv(people, 'verified-contacts', 'full').csv).toContain("'=1+1");
  expect(templateCsv(people, 'submitted-contacts', 'full').rowCount).toBe(4);
});

it('keeps the international prefix for valid numbers and rejects phone formula payloads', () => {
  const mobile = '03' + '0'.repeat(9);
  const cells = contactCells({ ...base, mobile });
  expect(cells).toHaveLength(36);
  expect(contactHeaders[12]).toBe(contactHeaders[13]);
  expect(cells[12] === '+92' + mobile.slice(1)).toBe(true);
  expect(cells[13]).toBe('');
  expect(contactCells({ ...base, mobile: '+1+1' })[12]).toBe('');
  const { csv } = templateCsv([{ ...people[0], mobile }], 'verified-contacts', 'full');
  expect(csv.includes('"' + cells[12] + '"')).toBe(true);
});

it('keeps identifiers out of contact projections and masks workbook CNICs', () => {
  const db = drizzle.mock({ schema });
  const scope = reportScope({ submitted: '1' });
  expect(reportQuery(db, scope, 'contacts').toSQL().sql).not.toContain('cnic');
  expect(reportQuery(db, scope, 'template').toSQL().sql).toContain('right(regexp_replace(');
  expect(reportQuery(db, scope, 'template-csv').toSQL().sql).not.toContain('right(');
});
