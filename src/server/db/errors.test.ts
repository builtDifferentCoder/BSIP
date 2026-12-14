import { DrizzleQueryError } from 'drizzle-orm/errors';
import { expect, it } from 'vitest';
import { databaseErrorSummary } from './errors';

function postgresError(fields: Record<string, string>) {
  return Object.assign(new Error(fields.message), fields);
}

it('reports the Postgres code, table, constraint and message without query parameters or detail', () => {
  const cause = postgresError({
    code: '23503', table: 'applications', constraint: 'applications_user_id_users_id_fk',
    message: 'update or delete on table "users" violates foreign key constraint', detail: 'Key (cnic)=(8230381460001)',
  });
  const wrapped = new DrizzleQueryError('delete from "users" where "cnic" = $1', ['8230381460001'], cause);
  const summary = databaseErrorSummary(new Error('transaction failed', { cause: wrapped }));
  expect(summary).toBe('code=23503 table=applications constraint=applications_user_id_users_id_fk '
    + 'message=update or delete on table "users" violates foreign key constraint');
  expect(summary).not.toContain('8230381460001');
});

it('hides input quoted in a message and long digit runs', () => {
  expect(databaseErrorSummary(postgresError({ code: '22P02', message: 'invalid input syntax for type uuid: "8230381460001"' })))
    .toBe('code=22P02 message=invalid input syntax for type uuid: [value]');
  expect(databaseErrorSummary(postgresError({ code: 'P0001', message: 'value 8230381460001 rejected' })))
    .toBe('code=P0001 message=value [digits] rejected');
});

it('names only the error type when no database error is present', () => {
  expect(databaseErrorSummary(new TypeError('secret@example.invalid'))).toBe('non-database error: TypeError');
  expect(databaseErrorSummary('text')).toBe('non-database error: string');
});
