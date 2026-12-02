'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Card, Result, TextField } from '@/components/ui';
import { loginSchema, signupSchema } from '@/features/application/schema/auth';
import type { AuthError } from '@/features/auth/types';

type Fields = { email: string; password: string; fullName?: string; confirmPassword?: string };
const fieldNames = ['email', 'password', 'fullName', 'confirmPassword'] as const;

export function AuthForm({ mode, next }: { mode: 'login' | 'signup'; next: string | null }) {
  const signup = mode === 'signup';
  const title = signup ? 'Create account' : 'Log in';
  const pending = useRef(false);
  const alternate = (signup ? '/login' : '/signup') + (next ? '?' + new URLSearchParams({ next }) : '');
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<Fields>({
    resolver: zodResolver(signup ? signupSchema : loginSchema) as Resolver<Fields>,
    mode: 'onBlur',
  });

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
      <form method="post" noValidate onSubmit={(event) => void handleSubmit(submit)(event)}>
        {signup && <TextField label="Full name" autoComplete="name" required error={errors.fullName?.message} {...register('fullName')} />}
        <TextField label="Email" type="email" autoComplete="email" required error={errors.email?.message} {...register('email')} />
        <TextField label="Password" type="password" autoComplete={signup ? 'new-password' : 'current-password'}
          required error={errors.password?.message} {...register('password')} />
        {signup && <TextField label="Confirm password" type="password" autoComplete="new-password"
          required error={errors.confirmPassword?.message} {...register('confirmPassword')} />}
        {errors.root?.message && <Result tone="warn">{errors.root.message}</Result>}
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Please wait…' : title}</Button>
      </form>
      <p className="muted">{signup ? 'Already have an account? ' : "Don't have an account? "}
        <Link href={alternate}>{signup ? 'Log in' : 'Create one'}</Link></p>
    </Card>
  );
}
