import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import { migrateTemporaryPostgres } from './temporary-postgres.test-support';

it('moves every existing voucher to the closing date, changes nothing else and restores the locks', async () => {
  const db = new PGlite();
  try {
    await migrateTemporaryPostgres(db, 0, 19);
    await db.exec(`
      INSERT INTO users (cnic, email, full_name, password_hash)
        SELECT '352021234567' || n, n || '@example.invalid', 'Candidate ' || n, 'fixture' FROM generate_series(1, 4) n;
      INSERT INTO admins (email, full_name, password_hash) VALUES ('staff@example.invalid', 'Staff', 'fixture');
      INSERT INTO applications (user_id, status) SELECT id, 'submitted' FROM users;
      INSERT INTO vouchers (voucher_no, application_id, user_id, amount, fee_per_post, posts, bank_snapshot, due_date, issued_at, updated_at)
        SELECT 'DUE-' || left(u.email, 1), a.id, u.id, 1500, 1500, ARRAY['driver'], '{"bankName":"Bank"}',
          DATE '2026-12-15' + left(u.email, 1)::int * 5, '2026-12-05T10:00:00Z', '2026-12-05T10:00:00Z'
        FROM applications a JOIN users u ON u.id = a.user_id;
      UPDATE vouchers SET status = 'unverified', receipt_key = voucher_no, receipt_content_type = 'image/jpeg',
        receipt_filename = 'receipt.jpg', receipt_bytes = 400, transaction_ref = voucher_no, paid_amount = 1500,
        paid_on = '2026-12-06', payment_channel = '1bill', receipt_submitted_at = '2026-12-06T10:00:00Z' WHERE voucher_no <> 'DUE-1';
      UPDATE vouchers SET status = 'verified', verified_at = now(), verified_by = (SELECT id FROM admins) WHERE voucher_no = 'DUE-3';
      UPDATE vouchers SET status = 'rejected', rejection_reason = 'Fake slip' WHERE voucher_no = 'DUE-4';
    `);
    const others = () => db.query("SELECT to_jsonb(v) - 'due_date' AS voucher FROM vouchers v ORDER BY voucher_no");
    const before = (await others()).rows;
    for (const [migration, closingDate] of [[20, '2026-12-24'], [21, '2026-12-31']] as const) {
      await migrateTemporaryPostgres(db, migration, migration);
      expect((await db.query('SELECT status, due_date::text FROM vouchers ORDER BY voucher_no')).rows).toEqual(
        ['pending', 'unverified', 'verified', 'rejected'].map((status) => ({ status, due_date: closingDate })));
      expect((await others()).rows).toEqual(before);
    }
    await expect(db.exec("UPDATE vouchers SET due_date = '2027-01-01'")).rejects.toMatchObject({ code: '23514' });
    expect((await db.query("SELECT tgname FROM pg_trigger WHERE tgrelid = 'vouchers'::regclass AND tgenabled <> 'O'")).rows).toEqual([]);
  } finally {
    await db.close();
  }
}, 60_000);
