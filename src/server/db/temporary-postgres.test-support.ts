import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

export async function migrateTemporaryPostgres(db: PGlite, from = 0, to = Infinity) {
  const journal = JSON.parse(await readFile('drizzle/meta/_journal.json', 'utf8')) as {
    entries: Array<{ idx: number; tag: string }>;
  };
  for (const migration of journal.entries) {
    if (migration.idx >= from && migration.idx <= to) {
      await db.exec(await readFile('drizzle/' + migration.tag + '.sql', 'utf8'));
    }
  }
}
