import type { VisitCount } from '@/features/visits/schema';
import { publicEnv } from '@/lib/env';
import { databaseErrorSummary } from '@/server/db/errors';
import { isCountableVisit } from '@/server/visits/eligibility';
import { addHomeVisit, readHomeVisits } from '@/server/visits/service';

export const runtime = 'nodejs';

function respond(count: number | null) {
  return Response.json({ count } satisfies VisitCount, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  try {
    const countable = isCountableVisit(request.headers, publicEnv.NEXT_PUBLIC_APP_URL);
    return respond(await (countable ? addHomeVisit() : readHomeVisits()));
  } catch (error) {
    console.error('home visit counter failed: ' + databaseErrorSummary(error));
    return respond(null);
  }
}
