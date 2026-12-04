import { z } from 'zod';
import { mobileFormat } from './common';
import { cnicSchema } from './cnic';

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z.string().max(72, 'Use a password of at most 72 bytes.')
  .refine((value) => new TextEncoder().encode(value).length <= 72, 'Use a password of at most 72 bytes.');
const signupPassword = password.refine(
  (value) => value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value),
  'Use at least 8 characters and include a letter and a number.',
);

export const signupSchema = z.strictObject({
  fullName: z.string().trim().min(3).max(80), cnic: cnicSchema,
  mobile: z.string().trim().regex(mobileFormat, 'Enter an 11-digit mobile number starting with 03.'),
  email: emailSchema,
  password: signupPassword, confirmPassword: password,
}).refine((values) => values.password === values.confirmPassword, {
  path: ['confirmPassword'], message: 'Enter the same password in both fields.',
});

export const loginSchema = z.strictObject({
  cnic: cnicSchema, password: password.refine((value) => value.length > 0, 'Enter your password.'),
});
