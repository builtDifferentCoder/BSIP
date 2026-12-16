import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/visits/home/route';
import { publicEnv } from '@/lib/env';
import { migrateTemporaryPostgres } from '../db/temporary-postgres.test-support';

let pg: PGlite;
let database: PgliteDatabase;
vi.mock('server-only', () => ({}));
vi.mock('../db/client', () => ({ get db() { return database; } }));

const origin = new URL(publicEnv.NEXT_PUBLIC_APP_URL).origin;

async function visit(headers: Record<string, string> = { Origin: origin }) {
  const response = await POST(new Request(origin + '/api/visits/home', {
    method: 'POST', headers: { 'User-Agent': 'Mozilla/5.0', ...headers },
  }));
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  return (await response.json() as { count: number | null }).count;
}

beforeEach(async () => {
  pg = new PGlite();
  await migrateTemporaryPostgres(pg);
  database = drizzle(pg);
}, 60_000);
afterEach(async () => {
  vi.restoreAllMocks();
  if (!pg.closed) await pg.close();
});

it('counts every one of 10 concurrent visits', async () => {
  const counts = await Promise.all(Array.from({ length: 10 }, () => visit()));
  expect(counts.toSorted((a, b) => Number(a) - Number(b))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect((await pg.query('SELECT key, count FROM site_counters')).rows).toEqual([{ key: 'home_visits', count: 10 }]);
});

it('returns the current count without counting bots or requests from elsewhere', async () => {
  expect(await visit()).toBe(1);
  for (const agent of ['Googlebot/2.1', 'Some Crawler', 'Baiduspider']) {
    expect(await visit({ Origin: origin, 'User-Agent': agent })).toBe(1);
  }
  expect(await visit({})).toBe(1);
  expect(await visit({ Origin: 'https://example.invalid' })).toBe(1);
  expect(await visit({ Origin: 'null' })).toBe(1);
  expect(await visit({ Referer: origin + '/' })).toBe(2);
  expect(await visit({ Origin: 'https://preview.example.invalid', Host: 'preview.example.invalid' })).toBe(3);
});

it('returns a null count when the database fails', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await pg.exec('DROP TABLE site_counters');
  expect(await visit()).toBeNull();
  expect(log.mock.calls[0][0]).toContain('code=42P01');
});
