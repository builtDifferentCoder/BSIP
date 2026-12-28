import { downloadQuery, reportCsv } from '@/features/admin/reports';
import { auditLog } from '@/server/admin-auth/audit';
import { exportFilename } from '@/server/admin/export-filename';
import { loadReports } from '@/server/admin/reports';
import { RouteError } from '@/server/auth/errors';
import { withRoute } from '@/server/auth/with-route';

export const GET = withRoute(async ({ request, user }) => {
  const params = new URL(request.url).searchParams;
  const parsed = downloadQuery.safeParse(Object.fromEntries(params));
  if (!parsed.success || params.size !== Object.keys(parsed.data).length) {
    throw new RouteError(400, 'VALIDATION_ERROR', 'Invalid report or filters.');
  }
  const { report, ...filters } = parsed.data;
  const { db } = await import('@/server/db/client');
  const { csv, rowCount } = reportCsv(await loadReports(db, filters, report), report);
  await db.transaction(tx => auditLog(tx, user.id, 'report.export', { type: 'export' },
    { report, filters, rowCount }, 'redacted'));
  return new Response(new Blob([csv]).stream(), { headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="' + exportFilename(report, 'csv', new Date()) + '"',
  } });
}, { auth: 'admin' });
