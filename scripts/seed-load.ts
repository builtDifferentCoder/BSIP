import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { PgDialect } from 'drizzle-orm/pg-core';
import { applicantQuery } from '../src/features/admin/applicants';
import { isProductionDeployment, loadAppTimezone, secureAuthCookie } from '../src/lib/env';
import { applicantListQuery } from '../src/server/admin/applicants';
import { statsStatement } from '../src/server/admin/stats';
import * as schema from '../src/server/db/schema';
import { migrateTemporaryPostgres } from '../src/server/db/temporary-postgres.test-support';

async function main() {
  if (isProductionDeployment() || secureAuthCookie()) throw new Error('The load check is development-only.');
  const db = new PGlite();
  try {
    await migrateTemporaryPostgres(db);
    await db.exec(`
      INSERT INTO admins(email, full_name, password_hash) VALUES ('load-admin@example.invalid', 'Load admin', 'fixture');
      INSERT INTO users (email, full_name, password_hash, cnic, created_at)
      SELECT 'load-' || n || '@example.invalid', 'Candidate ' || n, 'fixture', '35202' || lpad(n::text, 8, '0'),
        now() - (n % 365) * interval '1 day'
      FROM generate_series(1, 20000) AS fixture(n);

      INSERT INTO applications (user_id, status, test_centre, province, district, posts, submitted_at, data)
      SELECT id, 'submitted',
        (ARRAY['Peshawar','Islamabad','Lahore','Karachi','Quetta'])[(n % 5) + 1],
        (ARRAY['Punjab','Sindh','Khyber Pakhtunkhwa','Balochistan'])[(n % 4) + 1],
        (ARRAY['Lahore','Karachi','Peshawar','Quetta'])[(n % 4) + 1],
        CASE WHEN n % 5 = 0 THEN ARRAY['driver','it-asst'] ELSE ARRAY['driver'] END, created_at,
        jsonb_build_object('personal', jsonb_build_object('fullName', full_name), 'additionalInformation', repeat('x', 400))
      FROM (SELECT *, split_part(split_part(email, '-', 2), '@', 1)::int AS n FROM users) AS fixture
      WHERE n % 4 <> 0;

      INSERT INTO vouchers (voucher_no, application_id, user_id, amount, fee_per_post, posts, bank_snapshot, due_date)
      SELECT 'LOAD-' || split_part(split_part(u.email, '-', 2), '@', 1),
        a.id, u.id, 1500 * cardinality(a.posts), 1500, a.posts, '{}', current_date + 14
      FROM applications a JOIN users u ON u.id = a.user_id;

      UPDATE vouchers SET status = 'unverified', receipt_public_id = voucher_no,
        receipt_url = 'https://example.invalid/receipt.jpg', receipt_format = 'jpg', transaction_ref = voucher_no,
        paid_amount = amount, paid_on = current_date, payment_channel = '1bill',
        receipt_submitted_at = now() - split_part(voucher_no, '-', 2)::int * interval '1 second'
      WHERE split_part(voucher_no, '-', 2)::int % 4 >= 2;

      UPDATE vouchers SET status = 'verified', verified_at = now(), verified_by = (SELECT id FROM admins)
      WHERE split_part(voucher_no, '-', 2)::int % 4 = 3;
      ANALYZE;
    `);

    const queryBuilder = drizzle.mock({ schema });
    const dialect = new PgDialect();
    const statements = [
      ['All applicants', applicantListQuery(queryBuilder, applicantQuery.parse({})).toSQL()],
      ['Unverified table', applicantListQuery(queryBuilder, applicantQuery.parse({ status: 'unverified' })).toSQL()],
      ['Search and filters', applicantListQuery(queryBuilder, applicantQuery.parse({ q: 'Candidate 10', post: 'driver', centre: 'Lahore' })).toSQL()],
      ['30-day statistics', dialect.sqlToQuery(statsStatement({ range: '30d', granularity: 'day' }, loadAppTimezone(), new Date()))],
      ['All-time statistics', dialect.sqlToQuery(statsStatement({ range: 'all', granularity: 'week' }, loadAppTimezone(), new Date()))],
    ] as const;

    for (const [label, { sql, params }] of statements) {
      const result = await db.query<{ 'QUERY PLAN': Array<{ 'Execution Time': number }> }>(
        'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + sql, params,
      );
      if (process.argv.includes('--verbose')) console.info(JSON.stringify(result.rows[0]['QUERY PLAN'][0]));
      const ms = result.rows[0]['QUERY PLAN'][0]['Execution Time'];
      console.info(label + ' — ' + ms.toFixed(2) + ' ms');
      if (ms > 200) console.warn(label + ' exceeded 200 ms in this runtime.');
    }
  } finally {
    await db.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Admin load check failed.');
  process.exitCode = 1;
});
