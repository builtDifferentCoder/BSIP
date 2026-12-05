import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

type Parameter = string | number | null;
export type SqlSession = {
  query: (statement: string, parameters?: Parameter[]) => Promise<{ rows: Record<string, unknown>[] }>;
  close: () => Promise<void>;
};

export function databaseContract(connect: () => Promise<SqlSession>) {
  describe('BASIP PostgreSQL schema', () => {
    let session: SqlSession;
    const query: SqlSession['query'] = (statement, parameters) => session.query(statement, parameters);

    beforeAll(async () => { session = await connect(); });
    afterAll(async () => { await session?.close(); });
    beforeEach(async () => {
      await query('BEGIN');
      await query('TRUNCATE application_edits, application_documents, pending_asset_deletions, vouchers, applications, login_attempts, users');
    });
    afterEach(async () => { if (session) await query('ROLLBACK'); });

    async function fails(statement: string, code: string | RegExp, parameters?: Parameter[]) {
      await query('SAVEPOINT expected_failure');
      try {
        await expect(query(statement, parameters)).rejects.toMatchObject({
          code: typeof code === 'string' ? code : expect.stringMatching(code),
        });
      } finally {
        await query('ROLLBACK TO SAVEPOINT expected_failure');
        await query('RELEASE SAVEPOINT expected_failure');
      }
    }

    let accountNumber = 0;
    async function user(email: string) {
      const result = await query(`INSERT INTO users(email, cnic, full_name, password_hash)
        VALUES ($1, $2, 'Test Candidate', 'fixture-hash') RETURNING id`, [email, '35203' + String(++accountNumber).padStart(8, '0')]);
      return String(result.rows[0].id);
    }

    async function application(owner: string, cnic = '1234512345671') {
      const result = await query(`INSERT INTO applications(user_id, cnic) VALUES ($1, $2) RETURNING id`, [owner, cnic]);
      return String(result.rows[0].id);
    }

    async function submit(id: string) {
      return query(`UPDATE applications SET status = 'submitted', full_name = 'Candidate',
        father_name = 'Parent', date_of_birth = '2003-05-01', gender = 'Female', domicile = 'Lahore',
        posts = ARRAY['udc'], fee_per_post = 1500, fee_total = 1500,
        submitted_at = now(), declaration_accepted_at = now() WHERE id = $1`, [id]);
    }

    async function document(id: string, path: string, position = 0) {
      const result = await query(`INSERT INTO application_documents(
        application_id, field_path, position, cloudinary_public_id, secure_url, resource_type,
        delivery_type, format, bytes, original_filename
      ) VALUES ($1, $2, $3, 'basip/fixture/doc', 'https://example.invalid/doc', 'image', 'authenticated', 'jpg', 200, 'photo.jpg')
      RETURNING id`, [id, path, position]);
      return String(result.rows[0].id);
    }

    async function voucher(id: string, owner: string, number: string) {
      const result = await query(`INSERT INTO vouchers(
        application_id, user_id, voucher_no, amount, fee_per_post, posts, bank_snapshot, due_date
      ) VALUES ($1, $2, $3, 1500, 1500, ARRAY['udc'], '{"bankName":"DEMO Bank"}', '2026-05-15')
      RETURNING id, status`, [id, owner, number]);
      expect(result.rows[0].status).toBe('pending');
      return String(result.rows[0].id);
    }

    const submitReceipt = `UPDATE vouchers SET status = 'unverified', receipt_public_id = 'basip/fixture/receipt',
      receipt_url = 'https://example.invalid/receipt', receipt_format = 'pdf', transaction_ref = $2,
      paid_amount = 1500, paid_on = current_date, payment_channel = 'Bank branch', receipt_submitted_at = now()
      WHERE id = $1`;

    it('permits only one application per user and restricts owner deletion', async () => {
      const owner = await user('one@example.invalid');
      await application(owner);
      await fails('INSERT INTO applications(user_id) VALUES ($1)', '23505', [owner]);
      await fails('DELETE FROM users WHERE id = $1', /^(23001|23503)$/, [owner]);
      await fails(`INSERT INTO users(email, cnic, full_name, password_hash) VALUES ('UPPER@example.invalid', '3520399999999', 'Test', 'hash')`, '23514');
    });

    it('permits duplicate draft CNICs and rejects a second submission', async () => {
      const first = await application(await user('first@example.invalid'));
      const second = await application(await user('second@example.invalid'));
      await submit(first);
      await fails(`UPDATE applications SET status = 'submitted' WHERE id = $1`, '23505', [second]);
      await query(`UPDATE applications SET cnic = '1234512345672' WHERE id = $1`, [second]);
      await submit(second);
    });

    it('locks extracted application fields and permits edits to other data', async () => {
      const id = await application(await user('fields@example.invalid'));
      await submit(id);
      for (const assignment of [
        "full_name = 'Edit'", "father_name = 'Edit'", "date_of_birth = '2000-01-01'", "cnic = '1234512345672'",
        "gender = 'Male'", "domicile = 'Karachi'", "posts = ARRAY['driver']", 'fee_per_post = 0', 'fee_total = 0',
        'submitted_at = NULL', 'declaration_accepted_at = NULL', "status = 'draft'",
      ]) await fails(`UPDATE applications SET ${assignment} WHERE id = $1`, '23514', [id]);

      const result = await query(`UPDATE applications SET data = '{"personal":{"mobile":"03001234567"}}',
        version = version + 1 WHERE id = $1 RETURNING data, version`, [id]);
      expect(result.rows[0]).toMatchObject({ version: 2, data: { personal: { mobile: '03001234567' } } });
    });

    it('locks submitted evidence, prevents moving into a locked path, and permits editable files', async () => {
      const id = await application(await user('documents@example.invalid'));
      const locked = await document(id, 'personal.photo');
      const editable = await document(id, 'documents.experience');
      await document(id, 'documents.experience', 1);
      await fails(`UPDATE application_documents SET position = 1 WHERE id = $1`, '23505', [editable]);
      await query(`UPDATE application_documents SET bytes = 201 WHERE id = $1`, [locked]);
      await submit(id);
      await fails('UPDATE application_documents SET bytes = 202 WHERE id = $1', '23514', [locked]);
      await fails('DELETE FROM application_documents WHERE id = $1', '23514', [locked]);
      await fails(`UPDATE application_documents SET field_path = 'technical.licences[0].certificate' WHERE id = $1`, '23514', [editable]);
      await fails(`UPDATE application_documents SET field_path = 'technical.certificate' WHERE id = $1`, '23514', [editable]);
      await fails(`INSERT INTO application_documents(application_id, field_path, cloudinary_public_id,
        secure_url, resource_type, delivery_type, format, bytes, original_filename)
        VALUES ($1, 'technical.pcaa.photo', 'fixture', 'https://example.invalid/doc',
                'image', 'authenticated', 'jpg', 200, 'photo.jpg')`, '23514', [id]);
      await query('UPDATE application_documents SET bytes = 202 WHERE id = $1', [editable]);
      await query('DELETE FROM application_documents WHERE id = $1', [editable]);
      await document(id, 'academics.1.certificate');
    });

    it('freezes voucher details, accepts one receipt and allows admin verification', async () => {
      const owner = await user('voucher@example.invalid');
      const reviewer = (await query(`INSERT INTO admins(email, full_name, password_hash)
        VALUES ('admin@example.invalid', 'Reviewer', 'fixture-hash') RETURNING id`)).rows[0]?.id;
      const id = await application(owner);
      await submit(id);
      const voucherId = await voucher(id, owner, 'TEST-2026-000001');
      for (const assignment of [
        "voucher_no = 'other'", 'amount = 0', 'fee_per_post = 0', "posts = ARRAY['driver']",
        "bank_snapshot = '{}'", "issued_at = '2026-01-02'", "due_date = '2026-01-02'",
        "receipt_public_id = 'early'", "status = 'unverified'", "status = 'verified'",
      ]) await fails(`UPDATE vouchers SET ${assignment} WHERE id = $1`, '23514', [voucherId]);

      await query(submitReceipt, [voucherId, 'REF-AB12']);
      await fails(submitReceipt, '23514', [voucherId, 'REF-AB13']);
      await fails(`UPDATE vouchers SET status = 'pending' WHERE id = $1`, '23514', [voucherId]);
      const verify = `UPDATE vouchers SET status = 'verified', verified_at = now(), verified_by = $2 WHERE id = $1 RETURNING status`;
      await fails(verify, '23514', [voucherId, owner]);
      expect((await query(verify, [voucherId, String(reviewer)])).rows[0]?.status).toBe('verified');
      await fails('UPDATE vouchers SET verified_by = NULL WHERE id = $1', '23514', [voucherId]);
    });

    it('rejects duplicate receipt references across vouchers', async () => {
      const a = await user('voucher-a@example.invalid');
      const b = await user('voucher-b@example.invalid');
      const first = await voucher(await application(a), a, 'TEST-2026-000101');
      const second = await voucher(await application(b), b, 'TEST-2026-000102');
      await query(submitReceipt, [first, 'REF-AB12']);
      await fails(submitReceipt, '23505', [second, 'REF-AB12']);
    });

    it('allocates increasing voucher numbers', async () => {
      const result = await query(`SELECT nextval('voucher_no_seq') AS first, nextval('voucher_no_seq') AS second`);
      expect(BigInt(String(result.rows[0].second))).toBeGreaterThan(BigInt(String(result.rows[0].first)));
    });

    it('updates timestamps on every table', async () => {
      const owner = await user('timestamps@example.invalid');
      const id = await application(owner);
      await document(id, 'documents.experience');
      await voucher(id, owner, 'TEST-2026-000200');
      await query(`INSERT INTO application_edits(application_id, user_id, changed_paths, "before", "after")
        VALUES ($1, $2, ARRAY['personal.mobile'], '{}', '{}')`, [id, owner]);
      await query(`INSERT INTO login_attempts(cnic, ip, succeeded) VALUES ('3520399999999', '127.0.0.1', true)`);
      for (const table of ['users', 'applications', 'vouchers', 'application_documents', 'application_edits', 'login_attempts']) {
        const result = await query(`UPDATE ${table} SET updated_at = '2000-01-01T00:00:00Z'
          RETURNING updated_at > '2000-01-01T00:00:00Z'::timestamptz AS refreshed`);
        expect(result.rows[0]?.refreshed, table).toBe(true);
      }
    });
  });
}
