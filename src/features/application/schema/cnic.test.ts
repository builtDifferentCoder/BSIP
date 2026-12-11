import { expect, it } from 'vitest';
import { cnicSchema, formatCnic, maskCnic } from './cnic';

it.each(['3520212345671', '35202-1234567-1', ' 35202 1234567 1 '])('normalizes %s', (value) => {
  expect(cnicSchema.parse(value)).toBe('3520212345671');
});

it.each([
  ['82303-8146000-1', '8230381460001'],
  ['95202-1234567-1', '9520212345671'],
])('accepts and normalizes %s', (input, normalized) => {
  expect(cnicSchema.parse(input)).toBe(normalized);
});

it.each(['352021234567', '052021234567', '35202-123456A-1'])('rejects invalid digits or length in %s', (value) => {
  expect(cnicSchema.safeParse(value).error?.issues[0].message)
    .toBe('Enter your 13-digit CNIC number, e.g. 35202-1234567-1');
});

it('rejects a 13-digit CNIC starting with 0', () => {
  expect(cnicSchema.safeParse('05202-1234567-1').error?.issues[0].message)
    .toBe('A CNIC number cannot start with 0.');
});

it('formats full and partial CNICs and masks the dashboard value', () => {
  expect(formatCnic('3520212345671')).toBe('35202-1234567-1');
  expect(formatCnic('352021')).toBe('35202-1');
  expect(maskCnic('3520212345671')).toBe('35202-*******-1');
});
