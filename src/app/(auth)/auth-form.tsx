'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { useController, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Card, Result, TextField } from '@/components/ui';
import { loginSchema, signupSchema } from '@/features/application/schema/auth';
import { formatCnic } from '@/features/application/schema/cnic';
import type { AuthError } from '@/features/auth/types';
import { registrationClosedMessage } from '@/features/auth/registration';

type Fields = { cnic: string; mobile?: string; email?: string; password: string; fullName?: string; confirmPassword?: string };
const fieldNames = ['cnic', 'mobile', 'email', 'password', 'fullName', 'confirmPassword'] as const;

export function AuthForm({ mode, next, registrationOpen, passwordReset = false }: {
  mode: 'login' | 'signup'; next: string | null; registrationOpen: boolean; passwordReset?: boolean;
}) {
  const signup = mode === 'signup';
  const title = signup ? 'Create account' : 'Log in';
  const pending = useRef(false);
  const alternate = (signup ? '/login' : '/signup') + (next ? '?' + new URLSearchParams({ next }) : '');
  const { control, register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<Fields>({
    resolver: zodResolver(signup ? signupSchema : loginSchema) as Resolver<Fields>,
    mode: 'onBlur',
  });

  const { field: cnic } = useController({ control, name: 'cnic', defaultValue: '' });

  async function submit(input: Fields) {
    if (pending.current) return;
    pending.current = true;
    try {
      const response = await fetch('/api/auth/' + mode, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
      });
      if (response.ok) {
        window.location.assign(next ?? '/dashboard');
        return;
      }

      const { error } = await response.json() as { error: AuthError };
      if (error.code === 'CNIC_IN_USE') setError('cnic', { type: 'duplicate', message: error.message });
      if (error.code === 'EMAIL_IN_USE') setError('email', { type: 'server', message: error.message });
      for (const detail of error.fields ?? []) {
        const field = fieldNames.find((name) => name === detail.path);
        if (field) setError(field, { type: 'server', message: detail.message });
      }
      setError('root', { type: 'server', message: error.message });
    } catch {
      setError('root', { type: 'server', message: 'Could not connect to the portal. Try again.' });
    } finally {
      pending.current = false;
    }
  }

  return (
    <Card className="auth-card">
      <h2>{title}</h2>
      {passwordReset && <Result tone="ok">Your password has been changed. Log in with your CNIC and new password.</Result>}
      <form method="post" noValidate onSubmit={(event) => void handleSubmit(submit)(event)}>
        {signup && <TextField label="Full name" autoComplete="name" required error={errors.fullName?.message} {...register('fullName')} />}
        <TextField {...cnic} label="CNIC number" inputMode="numeric" autoComplete={signup ? 'off' : 'username'}
          placeholder="35202-1234567-1" required error={errors.cnic?.type === 'duplicate' ? undefined : errors.cnic?.message}
          aria-invalid={!!errors.cnic} onChange={(event) => cnic.onChange(formatCnic(event.target.value))} />
        {signup && <TextField label="Mobile number" type="tel" inputMode="numeric" autoComplete="tel-national"
          placeholder="03001234567" maxLength={11} required error={errors.mobile?.message} {...register('mobile')} />}
        {signup && <TextField label="Email" type="email" autoComplete="email" required error={errors.email?.message} {...register('email')} />}
        <TextField label="Password" type="password" autoComplete={signup ? 'new-password' : 'current-password'}
          required error={errors.password?.message} {...register('password')} />
        {!signup && <p className="muted"><Link href="/forgot-password">Forgot password?</Link></p>}
        {signup && <TextField label="Confirm password" type="password" autoComplete="new-password"
          required error={errors.confirmPassword?.message} {...register('confirmPassword')} />}
        {errors.root?.message && <Result tone="warn">{errors.cnic?.type === 'duplicate' ?
          <>An account with this CNIC already exists. <Link href={alternate}>Log in instead.</Link></> : errors.root.message}</Result>}
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Please wait…' : title}</Button>
      </form>
      {registrationOpen ? <p className="muted">{signup ? 'Already have an account? ' : "Don't have an account? "}
        <Link href={alternate}>{signup ? 'Log in' : 'Create one'}</Link></p> :
        <p className="muted">{registrationClosedMessage}</p>}
    </Card>
  );
}
