import { eligibilityCsv, eligibilityQuery } from '@/server/admin/eligibility-export';
import { exportFilename } from '@/server/admin/export-filename';
import { auditLog } from '@/server/admin-auth/audit';
import { applicationSettings } from '@/server/application/settings';
import { withRoute } from '@/server/auth/with-route';

export const runtime = 'nodejs';

export const GET = withRoute(async ({ user }) => {
  const { db } = await import('@/server/db/client');
  const now = new Date();
  const { csv, rowCount } = eligibilityCsv(await eligibilityQuery(db), applicationSettings(now));
  await db.transaction(tx => auditLog(tx, user.id, 'report.export', { type: 'export' },
    { report: 'eligibility', filters: { submitted: '1' }, rowCount }, 'redacted'));
  return new Response(new Blob([csv]).stream(), { headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="' + exportFilename('submitted-eligibility', 'csv', now) + '"',
  } });
}, { auth: 'admin' });
