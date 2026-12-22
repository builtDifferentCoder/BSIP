import { auditLog } from '@/server/admin-auth/audit';
import { exportFilename } from '@/server/admin/export-filename';
import { renderUnpaidWorkbook, unpaidApplicants } from '@/server/admin/unpaid-export';
import { clientIp } from '@/server/auth/throttle';
import { withRoute } from '@/server/auth/with-route';

export const runtime = 'nodejs';

export const GET = withRoute(async ({ request, user }) => {
  const { db } = await import('@/server/db/client');
  const rows = await unpaidApplicants(db);
  const workbook = await renderUnpaidWorkbook(rows);
  await db.transaction((tx) => auditLog(tx, user.id, 'export.unpaid', { type: 'export' }, { rowCount: rows.length }, clientIp(request)));
  // Stream the finished file: Vercel caps buffered function responses at 4.5 MB.
  return new Response(new Blob([Uint8Array.from(workbook)]).stream(), { headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': 'attachment; filename="' + exportFilename('unpaid-applicants', 'xlsx', new Date()) + '"',
  } });
}, { auth: 'admin' });
