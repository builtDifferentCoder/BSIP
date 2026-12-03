import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const runtime = 'nodejs';

export async function GET() {
  const source = await readFile(join(process.cwd(), 'node_modules/browser-image-compression/dist/browser-image-compression.js'), 'utf8');
  return new Response(source, { headers: {
    'Content-Type': 'text/javascript; charset=utf-8',
    'Cache-Control': 'public, max-age=3600',
  } });
}
