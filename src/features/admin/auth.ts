import { z } from 'zod';
import { emailSchema, loginSchema } from '@/features/application/schema/auth';
import { safeNext } from '@/features/auth/redirect';

export const adminLoginSchema = z.strictObject({ email: emailSchema, password: loginSchema.shape.password });

const password = loginSchema.shape.password.refine(
  (value) => value.length >= 10 && /[A-Za-z]/.test(value) && /\d/.test(value),
  'Use at least 10 characters including a letter and a number.',
);
export const adminCreateSchema = z.strictObject({
  fullName: z.string().trim().min(3).max(120), email: emailSchema,
  password, confirmPassword: loginSchema.shape.password,
}).refine((value) => value.password === value.confirmPassword, {
  path: ['confirmPassword'], message: 'Enter the same password in both fields.',
});

export const adminPasswordSchema = z.strictObject({
  currentPassword: loginSchema.shape.password, newPassword: password, confirm: loginSchema.shape.password,
}).refine((value) => value.newPassword === value.confirm, {
  path: ['confirm'], message: 'Enter the same password in both fields.',
});

export function adminNext(value: string | null | undefined) {
  const target = safeNext(value);
  if (!target) return null;
  const path = decodeURIComponent(target.split(/[?#]/, 1)[0]);
  return /^\/admin(?:\/|$)/.test(path) && !/^\/admin\/login(?:\/|$)/.test(path) ? target : null;
}

export function adminLoginPath(next: string) {
  const target = adminNext(next);
  return target ? '/admin/login?' + new URLSearchParams({ next: target }) : '/admin/login';
}

export type AdminSession = { id: string; email: string; fullName: string; isSuper: boolean; mustChange: boolean };
