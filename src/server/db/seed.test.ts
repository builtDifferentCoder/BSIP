import { expect, it } from 'vitest';
import { validateSeedPassword } from './seed';

it('enforces the production seed password guard', () => {
  expect(() => validateSeedPassword('superadmin', true)).toThrow('non-default password');
  expect(() => validateSeedPassword('short', true)).toThrow('at least 12 characters');
  expect(() => validateSeedPassword('superadmin', false)).not.toThrow();
  expect(() => validateSeedPassword('test-password-12', true)).not.toThrow();
});
