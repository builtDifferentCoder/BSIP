import { statsQueryParams } from '@/features/admin/stats';
import { auditLog } from '@/server/admin-auth/audit';
import { getStats } from '@/server/admin/stats-cache';
import { renderStatsPdf, statsPdfFilename } from '@/server/admin/stats-pdf';
import { RouteError } from '@/server/auth/errors';
import { clientIp } from '@/server/auth/throttle';
import { withRoute } from '@/server/auth/with-route';

export const runtime = 'nodejs';

export const GET = withRoute(async ({ request, user }) => {
  const query = statsQueryParams.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) throw new RouteError(422, 'INVALID_FILTER', 'Check the registration range and granularity.');
  const data = await getStats(query.data);
  const now = new Date();
  const pdf = await renderStatsPdf(data, query.data, now);
  const { db } = await import('@/server/db/client');
  await db.transaction((tx) => auditLog(tx, user.id, 'stats.export', { type: 'stats' }, query.data, clientIp(request)));
  return new Response(Uint8Array.from(pdf), { headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="' + statsPdfFilename(now) + '"',
  } });
}, { auth: 'admin' });
