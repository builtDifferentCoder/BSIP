import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import { migrateTemporaryPostgres } from './temporary-postgres.test-support';

it('moves legacy staff and retains verifier history while backfilling candidate locations', async () => {
  const db = new PGlite();
  try {
    await migrateTemporaryPostgres(db, 0, 2);
    await db.exec(`
      INSERT INTO users (id, email, full_name, password_hash, role)
      VALUES ('00000000-0000-4000-8000-000000000001', 'legacy@example.invalid', 'Legacy Staff', 'fixture', 'admin'),
      ('00000000-0000-4000-8000-000000000002', 'candidate@example.invalid', 'Candidate', 'fixture', 'user');
      INSERT INTO applications (id, user_id, status, data)
      VALUES ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002', 'submitted',
        '{"testCenter":"Lahore","personal":{"address":{"province":"Punjab","district":"Other","districtOther":"Custom district"}}}');
      INSERT INTO vouchers (voucher_no, application_id, user_id, amount, fee_per_post, posts, bank_snapshot, due_date)
      VALUES ('MIGRATION-VCH', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002',
        1500, 1500, ARRAY['driver'], '{}', current_date);
      UPDATE vouchers SET status = 'unverified', receipt_public_id = 'fixture/receipt',
        receipt_url = 'https://example.invalid', receipt_format = 'jpg', transaction_ref = 'migration-ref',
        paid_amount = 1500, paid_on = current_date, payment_channel = '1bill', receipt_submitted_at = now();
      UPDATE vouchers SET status = 'verified', verified_at = now(), verified_by = '00000000-0000-4000-8000-000000000001';
    `);
    await migrateTemporaryPostgres(db, 3, 12);
    expect((await db.query('SELECT email FROM users')).rows).toEqual([{ email: 'candidate@example.invalid' }]);
    expect((await db.query('SELECT email, is_super FROM admins')).rows)
      .toEqual([{ email: 'legacy@example.invalid', is_super: true }]);
    expect((await db.query('SELECT test_centre, province, district FROM applications')).rows)
      .toEqual([{ test_centre: 'Lahore', province: 'Punjab', district: 'Custom district' }]);
    expect((await db.query('SELECT a.email FROM vouchers v JOIN admins a ON a.id = v.verified_by')).rows)
      .toEqual([{ email: 'legacy@example.invalid' }]);
    expect((await db.query("SELECT to_regtype('user_role') AS legacy_role")).rows).toEqual([{ legacy_role: null }]);
    // The test centre is editable after submission (0012); identity columns stay locked.
    await expect(db.query("UPDATE applications SET test_centre = 'karachi'")).resolves.toMatchObject({ rowCount: 1 });
    await expect(db.query("UPDATE applications SET domicile = 'Karachi'")).rejects.toMatchObject({ code: '23514' });
  } finally {
    await db.close();
  }
}, 90_000);
