import { z } from 'zod';

const message = 'Enter your 13-digit CNIC number, e.g. 35202-1234567-1';

export function compactCnic(value: string) {
  return value.replace(/[\s-]/g, '');
}

export const cnicSchema = z.string({ error: message }).transform(compactCnic)
  .pipe(z.string().regex(/^\d{13}$/, message))
  .pipe(z.string().refine((value) => !value.startsWith('0'), 'A CNIC number cannot start with 0.'));

export function formatCnic(value: string | null | undefined) {
  if (!value) return '';
  const digits = compactCnic(value);
  if (!/^\d{1,13}$/.test(digits)) return value;
  return [digits.slice(0, 5), digits.slice(5, 12), digits.slice(12)].filter(Boolean).join('-');
}

export function maskCnic(value: string) {
  const digits = compactCnic(value);
  return digits.slice(0, 5) + '-*******-' + digits.slice(-1);
}
