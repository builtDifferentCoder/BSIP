import { expect, it } from 'vitest';
import { loginPath, safeNext } from './redirect';

it.each([
  undefined, null, '', 'https://other.example.invalid', '//other.example.invalid',
  '/\\other.example.invalid', '/..//other.example.invalid', '/%2fother.example.invalid',
  '/%5cother.example.invalid', '/%E0%A4%A', '/foo\tbar',
  '/login', '/signup?next=%2Fapply', '/api/auth/me', '/%6Cogin',
])('rejects an unsafe or recursive destination %s', (value) => expect(safeNext(value)).toBeNull());

it('preserves same-site paths and query parameters', () => {
  expect(safeNext('/apply?post=driver#documents')).toBe('/apply?post=driver#documents');
  expect(loginPath('/voucher?download=1')).toBe('/login?next=%2Fvoucher%3Fdownload%3D1');
  expect(loginPath('//other.example.invalid')).toBe('/login');
});
