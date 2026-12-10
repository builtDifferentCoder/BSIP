import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import { migrateTemporaryPostgres } from './temporary-postgres.test-support';

it('keeps legacy keys and preserves locks around document and receipt storage', async () => {
  const db = new PGlite();
  try {
    await migrateTemporaryPostgres(db, 0, 14);
    await db.exec(`
      INSERT INTO users (id, cnic, email, full_name, password_hash)
        VALUES ('00000000-0000-4000-8000-000000000001','3520212345671','fixture@example.invalid','Fixture','fixture');
      INSERT INTO applications (id, user_id)
        VALUES ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001');
      INSERT INTO application_documents VALUES (gen_random_uuid(), '00000000-0000-4000-8000-000000000002',
        'personal.photo', 0, 'legacy/photo', 'https://example.invalid/photo', 'image', 'authenticated', 'jpg', 300, 'photo.jpg', now(), now());
      UPDATE applications SET status = 'submitted';
      INSERT INTO vouchers (voucher_no, application_id, user_id, amount, fee_per_post, posts, bank_snapshot, due_date)
        VALUES ('TEST-0001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',
          1500,1500,ARRAY['driver'],'{}',current_date);
      UPDATE vouchers SET status = 'unverified', receipt_public_id = 'legacy/receipt',
        receipt_url = 'https://example.invalid/receipt', receipt_format = 'pdf', transaction_ref = 'TEST-REF',
        paid_amount = 1500, paid_on = current_date, payment_channel = 'Bank branch', receipt_submitted_at = now();
    `);
    await migrateTemporaryPostgres(db, 15, 15);
    expect((await db.query('SELECT storage_key, content_type, storage_legacy FROM application_documents')).rows).toEqual([
      { storage_key: 'legacy/photo', content_type: 'image/jpeg', storage_legacy: true },
    ]);
    expect((await db.query('SELECT receipt_key, receipt_content_type, storage_legacy FROM vouchers')).rows).toEqual([
      { receipt_key: 'legacy/receipt', receipt_content_type: 'application/pdf', storage_legacy: true },
    ]);
    await expect(db.exec('DELETE FROM application_documents')).rejects.toMatchObject({ code: '23514' });
    await expect(db.exec("UPDATE vouchers SET receipt_key = 'other'")).rejects.toMatchObject({ code: '23514' });
    await db.transaction(async (tx) => {
      await tx.exec("SET LOCAL basip.legacy_storage_migration = 'on'");
      await tx.exec("UPDATE application_documents SET storage_key = 'r2/photo.jpg', storage_legacy = false");
      await tx.exec("UPDATE vouchers SET receipt_key = 'r2/receipt.pdf', receipt_filename = 'receipt.pdf', receipt_bytes = 400, storage_legacy = false");
    });
    await expect(db.exec("UPDATE application_documents SET storage_key = 'other'")).rejects.toMatchObject({ code: '23514' });
    await expect(db.exec("UPDATE vouchers SET status = 'pending'")).rejects.toMatchObject({ code: '23514' });
    await db.exec("UPDATE vouchers SET status = 'rejected'");
    await migrateTemporaryPostgres(db, 16);
    expect((await db.query('SELECT status, rejection_reason FROM vouchers')).rows).toEqual([
      { status: 'rejected', rejection_reason: 'Your application is rejected' },
    ]);
    await expect(db.exec("UPDATE vouchers SET status = 'verified'")).rejects.toMatchObject({ code: '23514' });
    await expect(db.exec("UPDATE vouchers SET rejection_reason = NULL")).rejects.toMatchObject({ code: '23514' });
  } finally {
    await db.close();
  }
}, 60_000);
