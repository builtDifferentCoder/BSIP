import { applicationScript } from '@/features/application/reference.server';

export const dynamic = 'force-static';

export function GET() {
  return new Response(applicationScript(), {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
  });
}
