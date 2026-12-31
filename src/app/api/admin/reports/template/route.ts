import { reportScope, templateQuery } from '@/features/admin/reports';
import { auditLog } from '@/server/admin-auth/audit';
import { exportFilename } from '@/server/admin/export-filename';
import { renderReportWorkbook, templateCsv, templatePeople } from '@/server/admin/report-workbook';
import { reportQuery } from '@/server/admin/reports';
import { RouteError } from '@/server/auth/errors';
import { withRoute } from '@/server/auth/with-route';

export const runtime = 'nodejs';

export const GET = withRoute(async ({ request, user }) => {
  const params = new URL(request.url).searchParams;
  const parsed = templateQuery.safeParse(Object.fromEntries(params));
  if (!parsed.success || params.size !== Object.keys(parsed.data).length) {
    throw new RouteError(400, 'VALIDATION_ERROR', 'Invalid template or filters.');
  }
  const { file, format, layout = 'full', ...filters } = parsed.data;
  const { db } = await import('@/server/db/client');
  const scope = reportScope({
    ...filters, submitted: '1',
    paid: file.startsWith('verified-') ? '1' : filters.paid,
    unpaid: file.startsWith('submitted-') ? '1' : filters.unpaid,
  });
  const excel = format === 'xlsx';
  const view = file.endsWith('-centres') ? 'centres' :
    file.endsWith('-contacts') || layout === 'compact' ? 'contacts' : excel ? 'template' : 'template-csv';
  const people = templatePeople(await reportQuery(db, scope, view), filters);
  const result = file === 'workbook' || excel
    ? await renderReportWorkbook(people, file, layout) : templateCsv(people, file, layout);
  const body = 'bytes' in result ? result.bytes : result.csv;
  const label = file === 'workbook' ? 'candidate-reports' : file.endsWith('-candidates') ? file + '-' + layout : file;
  const filename = exportFilename(label, format, new Date());
  await db.transaction(tx => auditLog(tx, user.id, 'report.export', { type: 'export' },
    { report: label, format, filters, rowCount: result.rowCount }, 'redacted'));
  return new Response(new Blob([body]).stream(), { headers: {
    'Content-Type': excel ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="' + filename + '"',
  } });
}, { auth: 'admin' });
