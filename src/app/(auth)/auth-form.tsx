'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Button, Card, Result, TextField } from '@/components/ui';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const signup = mode === 'signup';
  const title = signup ? 'Create account' : 'Log in';
  const [error, setError] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (signup && fields.get('password') !== fields.get('confirmPassword')) {
      setError('Enter the same password in both fields.');
      return;
    }
    setError(signup ? 'Account creation is not available yet.' : 'Log in is not available yet.');
  }

  return (
    <Card className="auth-card">
      <h2>{title}</h2>
      <form method="post" onSubmit={submit}>
        {signup && <TextField label="Full name" name="fullName" autoComplete="name" required />}
        <TextField label="Email" name="email" type="email" autoComplete="email" required />
        <TextField label="Password" name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} required />
        {signup && <TextField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" required />}
        {error && <Result tone="warn">{error}</Result>}
        <Button type="submit">{title}</Button>
      </form>
      <p className="muted"><Link href={signup ? '/login' : '/signup'}>{signup ? 'Log in' : 'Create account'}</Link></p>
    </Card>
  );
}
