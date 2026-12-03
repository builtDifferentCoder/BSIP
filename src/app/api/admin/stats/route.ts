import { z } from 'zod';
import { statsQueryParams } from '@/features/admin/stats';
import { getStats, refreshStats } from '@/server/admin/stats-cache';
import { RouteError } from '@/server/auth/errors';
import { withRoute } from '@/server/auth/with-route';

export const GET = withRoute(async ({ request }) => {
  const query = statsQueryParams.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) throw new RouteError(422, 'INVALID_FILTER', 'Check the registration range and granularity.');
  return Response.json(await getStats(query.data));
}, { auth: 'admin' });

export const POST = withRoute(async () => {
  refreshStats();
  return new Response(null, { status: 204 });
}, { auth: 'admin', mutating: true, schema: z.strictObject({}) });
