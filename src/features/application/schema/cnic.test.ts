import { expect, it } from 'vitest';
import { cnicSchema, formatCnic, maskCnic } from './cnic';

it.each(['3520212345671', '35202-1234567-1', ' 35202 1234567 1 '])('normalizes %s', (value) => {
  expect(cnicSchema.parse(value)).toBe('3520212345671');
});

it.each(['352021234567', '35202-123456A-1', '0520212345671', '8520212345671'])('rejects %s', (value) => {
  expect(cnicSchema.safeParse(value).error?.issues[0].message)
    .toBe('Enter your 13-digit CNIC number, e.g. 35202-1234567-1');
});

it('formats full and partial CNICs and masks the dashboard value', () => {
  expect(formatCnic('3520212345671')).toBe('35202-1234567-1');
  expect(formatCnic('352021')).toBe('35202-1');
  expect(maskCnic('3520212345671')).toBe('35202-*******-1');
});
