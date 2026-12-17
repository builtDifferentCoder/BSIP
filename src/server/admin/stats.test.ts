import { PGlite } from '@electric-sql/pglite';
import { PgDialect } from 'drizzle-orm/pg-core';
import { expect, it, vi } from 'vitest';
import { postCountLabel, postStatsGroups } from '@/features/admin/stats';
import { migrateTemporaryPostgres } from '../db/temporary-postgres.test-support';
import { formatStats, statsStatement, type StatsAggregate } from './stats';

vi.mock('server-only', () => ({}));

it('aggregates 40 candidates with zero rows, multi-post submissions and contiguous zoned dates', async () => {
  const db = new PGlite();
  try {
    await migrateTemporaryPostgres(db);
    await db.exec(`
      INSERT INTO admins (email, full_name, password_hash) VALUES ('reviewer@example.invalid', 'Reviewer', 'fixture');
      INSERT INTO users (email, full_name, password_hash, cnic, created_at)
      SELECT 'stats-' || n || '@example.invalid', 'Candidate ' || n, 'fixture', '35202' || lpad(n::text, 8, '0'),
        CASE WHEN n <= 20 THEN '2030-01-06 18:30Z'::timestamptz ELSE '2030-01-06 19:30Z'::timestamptz END
      FROM generate_series(1, 40) AS series(n);

      INSERT INTO applications (user_id, status, test_centre, province, district, posts, submitted_at, data)
      SELECT u.id, 'submitted', CASE WHEN n % 2 = 1 THEN 'lahore' ELSE 'karachi' END,
        CASE WHEN n % 2 = 1 THEN 'Punjab' ELSE 'Sindh' END,
        CASE WHEN n % 2 = 1 THEN 'Lahore' ELSE 'Karachi' END,
        CASE WHEN n % 2 = 1 THEN ARRAY['driver', 'tech-asst-oproom'] ELSE ARRAY['driver'] END, u.created_at,
        CASE WHEN n % 4 = 1 THEN '{"postLicenceStreams":{"tech-asst-oproom":["B2"]}}'::jsonb
          WHEN n % 4 = 3 THEN '{"postLicenceStreams":{"tech-asst-oproom":["B1","B2"]}}'::jsonb ELSE '{}'::jsonb END
      FROM generate_series(1, 40) AS series(n)
      JOIN users u ON u.email = 'stats-' || n || '@example.invalid'
      WHERE n % 4 <> 0;

      INSERT INTO vouchers (voucher_no, application_id, user_id, amount, fee_per_post, posts, bank_snapshot, due_date)
      SELECT 'VCH-' || split_part(u.email, '-', 2), a.id, u.id, 1500, 1500, a.posts, '{}', '2030-01-10'
      FROM applications a JOIN users u ON u.id = a.user_id;

      UPDATE vouchers SET status = 'unverified', receipt_key = voucher_no, receipt_filename = 'receipt.jpg',
        receipt_content_type = 'image/jpeg', receipt_bytes = 200, transaction_ref = voucher_no, paid_amount = 1500, paid_on = '2030-01-07',
        payment_channel = '1bill', receipt_submitted_at = now()
      WHERE split_part(split_part(voucher_no, '-', 2), '@', 1)::int % 4 >= 2;

      UPDATE vouchers SET status = 'verified', verified_at = now(), verified_by = (SELECT id FROM admins)
      WHERE split_part(split_part(voucher_no, '-', 2), '@', 1)::int % 4 = 3;
      UPDATE vouchers SET status = 'rejected', rejection_reason = 'Fixture rejection reason' WHERE voucher_no = 'VCH-2@example.invalid';
    `);
    const now = new Date('2030-01-07T19:30:00Z');
    const timezone = 'Asia/Karachi';
    const dialect = new PgDialect();
    const { sql, params } = dialect.sqlToQuery(statsStatement({ range: '7d', granularity: 'day' }, timezone, now));
    const { rows: [aggregate] } = await db.query<StatsAggregate>(sql, params);
    const result = formatStats(aggregate, now, timezone);
    expect(result.totals).toEqual({ registered: 40, submitted: 30, unverified: 9, verified: 10 });
    expect(result.statuses.map((row) => row.count)).toEqual([10, 10, 9, 10, 1]);
    expect(result.centres).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: 'Lahore', count: 20 }),
      expect.objectContaining({ label: 'Karachi', count: 10 }),
      expect.objectContaining({ label: 'Islamabad', count: 0 }),
      expect.objectContaining({ id: 'quetta', label: 'Quetta', count: 0 }),
    ]));
    expect(result.centres.slice(0, 2).map(({ id }) => id)).toEqual(['lahore', 'karachi']);
    expect(result.centreProvinces).toEqual([
      { label: 'Balochistan', count: 0 }, { label: 'Islamabad (ICT)', count: 0 }, { label: 'Khyber Pakhtunkhwa', count: 0 },
      { label: 'Punjab', count: 20 }, { label: 'Sindh', count: 10 },
    ]);
    expect(result.posts).toHaveLength(18);
    expect(result.posts.slice(0, 2)).toMatchObject([
      { key: 'driver', count: 30, receipts: 19 }, { key: 'tech-asst-oproom', count: 20, receipts: 10, streams: { B1: 10, B2: 20 } },
    ]);
    expect(result.posts.slice(2).every((row) => row.count === 0 && row.receipts === 0)).toBe(true);
    const [technical, nontechnical] = postStatsGroups(result.posts);
    expect(technical.rows).toHaveLength(13);
    expect(technical.rows.map(({ key }) => key)).toEqual(expect.arrayContaining(['medical-asst', 'hf-asst']));
    expect(technical.rows[0]).toMatchObject({ key: 'tech-asst-oproom', count: 20 });
    expect(nontechnical.rows.map(({ key }) => key)).toEqual(['driver', 'assistant', 'it-asst', 'steno', 'udc']);
    expect([technical.count, nontechnical.count]).toEqual([20, 30]);
    // Ten pending vouchers and one rejected voucher are left out; multi-post candidates count under each post.
    expect([technical.receipts, nontechnical.receipts]).toEqual([10, 19]);
    expect(nontechnical.rows.map(postCountLabel)).toEqual(['30 (19)', '0 (0)', '0 (0)', '0 (0)', '0 (0)']);
    expect(technical.seats + nontechnical.seats).toBe(34);
    expect(result.provinces).toHaveLength(7);
    expect(result.districts).toEqual([
      { province: 'Punjab', district: 'Lahore', count: 20 }, { province: 'Sindh', district: 'Karachi', count: 10 },
    ]);
    expect(result.registrations.map((row) => row.count)).toEqual([0, 0, 0, 0, 20, 20, 0]);
    expect(result.registrations[4]).toEqual({ label: '2030-01-06', count: 20 });
    const weekly = dialect.sqlToQuery(statsStatement({ range: 'all', granularity: 'week' }, timezone, now));
    const weeklyStats = (await db.query<StatsAggregate>(weekly.sql, weekly.params)).rows[0];
    expect(weeklyStats.registrations).toEqual([{ label: '2029-12-31', count: 20 }, { label: '2030-01-07', count: 20 }]);
  } finally {
    await db.close();
  }
}, 90_000);
