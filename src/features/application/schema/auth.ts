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
const mobileNumber = z.string().trim().regex(mobileFormat, 'Enter an 11-digit mobile number starting with 03.');
const passwordFields = { password: signupPassword, confirmPassword: password };
const matchingPasswords = { path: ['confirmPassword'], message: 'Enter the same password in both fields.' };
const passwordsMatch = (values: { password: string; confirmPassword: string }) => values.password === values.confirmPassword;

export const signupSchema = z.strictObject({
  fullName: z.string().trim().min(3).max(80), cnic: cnicSchema,
  mobile: mobileNumber,
  email: emailSchema,
  ...passwordFields,
}).refine(passwordsMatch, matchingPasswords);

export const loginSchema = z.strictObject({
  cnic: cnicSchema, password: password.refine((value) => value.length > 0, 'Enter your password.'),
});

export const resetMobileSchema = z.string()
  .transform((value) => value.replace(/[\s-]/g, '').replace(/^\+92/, '0'))
  .pipe(mobileNumber);

export const verifyIdentitySchema = z.strictObject({ cnic: cnicSchema, mobile: resetMobileSchema });
export const resetPasswordSchema = z.strictObject(passwordFields).refine(passwordsMatch, matchingPasswords);

export const expiredPasswordReset = 'Your reset session has expired. Please verify your CNIC and mobile number again.';
