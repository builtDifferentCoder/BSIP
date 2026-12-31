import 'server-only';
import { PassThrough } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import ExcelJS from 'exceljs';
import { centreGroups, csvCell, templateSheets, type CandidateLayout, type TemplateFile, matchApplication, reportPostLabels, reportScope, type ApplicationRow, type Filters } from '@/features/admin/reports';
import { feeCategories } from '@/features/application/logic/fees';
import { totalFee } from '@/features/application/logic/derive';
import { formatCnic } from '@/features/application/schema/cnic';
import { formatMobile } from '@/features/application/schema/common';
import { portalDate } from '../application/settings';
import { contactCells, contactHeaders, contactsCsv } from './report-contacts';

const centreNames = ['Karachi', 'Sukkur', 'Multan', 'Lahore', 'Islamabad / Rawalpindi', 'Peshwar'];
const tagging = centreGroups.flatMap(([centre, cities]) => cities.map(city => [city, centre]));
const cityMap = new Map<string, string>(tagging.map(([city, centre]) => [city,
  centre === 'Sukkar' ? 'Sukkur' : centre === 'Islamabad/Rawalpindi' ? 'Islamabad / Rawalpindi' : centre]));

export function templatePeople(rows: (ApplicationRow & { email: string; voucherNo: string | null })[], filters: Filters) {
  const scope = reportScope(filters);
  return rows.flatMap(row => {
    if (!row.submittedAt) return [];
    const match = matchApplication(row, scope);
    if (!match) return [];
    return [{
      name: row.name, mobile: row.mobile, email: row.email, city: match.centre,
      centre: cityMap.get(match.centre) ?? 'Unmapped', posts: reportPostLabels(match),
      postCategories: match.applied.map(key => match.allLines.filter(line => line.posts.includes(key)).map(line => line.category)),
      cnic: row.cnic, voucher: row.voucherNo, submitted: portalDate(row.submittedAt),
      fee: totalFee(match.applied, row.fee, match.streams),
      categories: match.lines.map(line => line.category), verified: row.status === 'verified',
      status: row.status ?? 'Not issued',
    }];
  });
}

type People = ReturnType<typeof templatePeople>;

export function centreMatrix(people: People) {
  const totals = new Map(centreNames.map(name => [name, feeCategories.map(() => 0)]));
  for (const person of people) {
    const row = totals.get(person.centre) ?? feeCategories.map(() => 0);
    for (const category of person.categories) row[feeCategories.indexOf(category)]++;
    totals.set(person.centre, row);
  }
  return [...totals].map(([name, counts]) => [name, ...counts]);
}

type SheetId = typeof templateSheets[number];
const names: Record<SheetId, string> = {
  'verified-candidates': 'all verified ',
  'verified-centres': 'test center post  verified',
  'submitted-candidates': 'all data submitted but not veri',
  'submitted-centres': 'center wise post submitted',
  'verified-contacts': 'all verified data for messages',
  'submitted-contacts': 'all submitte data for messa (2)',
};

function candidateTable(people: People, layout: CandidateLayout) {
  const headers = ['Name', 'Mobile', 'Email', 'Test city', 'Test Center', 'Posts', 'Categories'];
  if (layout !== 'compact') headers.push('CNIC', 'Voucher number', 'Voucher status', 'Application fee (Rs)', 'Submitted (PKT)');
  const rows = people.flatMap(person => {
    const details = layout === 'compact' ? [] : [formatCnic(person.cnic), person.voucher ?? '', person.status, person.fee, person.submitted];
    const posts = layout === 'posts' ? person.posts : [person.posts.join(' | ')];
    return posts.map((post, i) => [
      person.name, formatMobile(person.mobile), person.email, person.city, person.centre, post,
      (layout === 'posts' ? person.postCategories[i] : [...new Set(person.postCategories.flat())]).join(', '), ...details,
    ]);
  });
  return { headers, rows, widths: [30, 18, 36, 21, 26, 56, 24, 20, 28, 21, 25, 22] };
}

function sheetData(people: People, id: SheetId, layout: CandidateLayout) {
  const list = people.filter(person => person.verified === id.startsWith('verified-'));
  if (id.endsWith('-centres')) {
    return { headers: ['test center', ...feeCategories], rows: centreMatrix(list), widths: [26, 25] };
  }
  if (id.endsWith('-contacts')) {
    const widths = contactHeaders.map((label, i) => i === 11 ? 38 : i === 1 ? 32 : label.length + 6);
    return { headers: contactHeaders, rows: list.map(contactCells), widths };
  }
  return candidateTable(list, layout);
}

export function templateCsv(people: People, id: SheetId, layout: CandidateLayout) {
  if (id.endsWith('-contacts')) {
    const list = people.filter(person => person.verified === id.startsWith('verified-'));
    return { csv: contactsCsv(list), rowCount: list.length };
  }
  const { headers, rows } = sheetData(people, id, layout);
  const csv = '\uFEFF' + [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  return { csv, rowCount: rows.length };
}

function writeHeading(row: ExcelJS.Row) {
  row.height = 30;
  row.eachCell(cell => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF006017' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true };
    cell.border = { bottom: { style: 'medium', color: { argb: 'FFF5BA14' } } };
  });
  row.commit();
}

function writeDataRow(tab: ExcelJS.Worksheet, cells: (string | number)[], candidates = false) {
  const row = tab.addRow(cells);
  let lines = 1;
  row.eachCell((cell, column) => {
    const numeric = typeof cell.value === 'number';
    const date = candidates && column === 12;
    if (candidates && column === 6) cell.value = cell.text.split(' | ').join('\n');
    if (date) {
      // The portal date is already in Pakistan time. Store its calendar day without a second timezone conversion.
      cell.value = new Date(cell.text + 'T00:00:00Z');
      cell.numFmt = 'dd mmm yyyy';
    } else if (numeric) {
      cell.numFmt = '#,##0';
    } else {
      cell.numFmt = '@';
      const capacity = Math.max(1, Math.floor((tab.getColumn(column).width ?? 15) * 0.86) - 2);
      const needed = cell.text.split('\n').reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / capacity)), 0);
      lines = Math.max(lines, needed);
    }
    const verified = candidates && column === 10 && cell.value === 'verified';
    cell.font = { name: 'Calibri', size: 11, bold: verified,
      color: { argb: verified ? 'FF006017' : 'FF20332B' } };
    cell.alignment = { horizontal: numeric ? 'right' : 'left', indent: 1, vertical: 'middle', wrapText: !numeric && !date };
    if (row.number % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F7F4' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFDCE8E0' } } };
  });
  row.height = Math.min(409, 10 + 16 * lines);
  row.commit();
}

export async function renderReportWorkbook(people: People, file: TemplateFile, layout: CandidateLayout) {
  const output = new PassThrough();
  const content = buffer(output);
  const book = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: output, useStyles: true });
  let rowCount = 0;
  for (const id of file === 'workbook' ? templateSheets : [file]) {
    const { headers, rows, widths } = sheetData(people, id, layout);
    rowCount += rows.length;
    const name = names[id];
    const tab = book.addWorksheet(name, {
      views: [{ state: 'frozen', ySplit: 1, xSplit: 1, showGridLines: false, zoomScale: 90 }],
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    tab.columns = headers.map((header, index) => ({
      header, width: Math.max(widths[index] ?? 12, header.length + 6),
      hidden: id.endsWith('-contacts') && ![1, 11, 12].includes(index),
    }));
    tab.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: headers.length } };
    writeHeading(tab.getRow(1));
    for (const cells of rows) writeDataRow(tab, cells, id.endsWith('-candidates'));
    if (id === 'verified-centres') {
      tab.addRow([]).commit();
      writeDataRow(tab, ['for Test center Taging']);
      writeHeading(tab.addRow(['Test city ', 'Test Center']));
      for (const mapping of tagging) writeDataRow(tab, mapping);
    }
    tab.commit();
  }
  await book.commit();
  return { bytes: Uint8Array.from(await content), rowCount };
}
