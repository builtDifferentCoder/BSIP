import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import { migrateTemporaryPostgres } from './temporary-postgres.test-support';

it('keeps the photograph as the only locked document and lets the application enforce the centre deadline', async () => {
  const db = new PGlite();
  try {
    await migrateTemporaryPostgres(db, 0, 12);
    expect((await db.query("SELECT is_locked_application_document_path('technical.pcaa.photo') AS locked")).rows)
      .toEqual([{ locked: true }]);
    await migrateTemporaryPostgres(db, 13);
    const paths = ['personal.photo', 'technical.pcaa.photo', 'driving.front', 'documents.bundle'];
    for (const path of paths) {
      const result = await db.query('SELECT is_locked_application_document_path($1) AS locked', [path]);
      expect(result.rows).toEqual([{ locked: path === 'personal.photo' }]);
    }
    await db.exec(`
      INSERT INTO users(email, full_name, password_hash, cnic)
      VALUES ('lock@example.invalid', 'Candidate', 'fixture', '3520212345671');
      INSERT INTO applications(user_id, status, test_centre, data)
      SELECT id, 'submitted', 'lahore', '{"personal":{"quota":"Punjab"}}' FROM users;
      UPDATE applications SET test_centre = 'islamabad';
    `);
    await expect(db.exec(`UPDATE applications SET data = '{"personal":{"quota":"GB"}}'`))
      .rejects.toMatchObject({ code: '23514' });
  } finally {
    await db.close();
  }
}, 90_000);
