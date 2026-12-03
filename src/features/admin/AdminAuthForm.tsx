'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Card, Result } from '@/components/ui';
import { loginSchema } from '@/features/application/schema/auth';
import { adminCreateSchema, adminPasswordSchema } from './auth';

const forms = {
  login: {
    title: 'Admin login', action: '/api/admin/auth/login', schema: loginSchema, button: 'Log in', success: '',
    fields: [['email', 'Email', 'email', 'username'], ['password', 'Password', 'password', 'current-password']],
  },
  admin: {
    title: 'Add admin', action: '/api/admin/admins', schema: adminCreateSchema, button: 'Add admin', success: 'Admin added.',
    fields: [['fullName', 'Full name', 'text', 'name'], ['email', 'Email', 'email', 'off'],
      ['password', 'Password', 'password', 'new-password'], ['confirmPassword', 'Confirm password', 'password', 'new-password']],
  },
  password: {
    title: 'Change password', action: '/api/admin/account/password', schema: adminPasswordSchema,
    button: 'Change password', success: 'Password changed.',
    fields: [['currentPassword', 'Current password', 'password', 'current-password'],
      ['newPassword', 'New password', 'password', 'new-password'], ['confirm', 'Confirm new password', 'password', 'new-password']],
  },
};

export function AdminAuthForm({ mode, next = '/admin' }: { mode: keyof typeof forms; next?: string }) {
  const config = forms[mode];
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    setError('');
    const form = event.currentTarget;
    const parsed = config.schema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setPending(true);
    try {
      const response = await fetch(config.action, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(parsed.data),
      });
      if (!response.ok) {
        const result: { error?: { message?: string } } = await response.json();
        setError(result.error?.message ?? 'The request failed. Try again.');
        return;
      }
      form.reset();
      if (mode === 'login') {
        window.location.assign(next);
        return;
      }
      setMessage(config.success);
      router.refresh();
    } catch {
      setError('The request failed. Try again.');
    } finally {
      setPending(false);
    }
  }

  return <Card className={mode === 'login' ? 'auth-card' : undefined}>
    <h2>{config.title}</h2>
    {error && <Result tone="no">{error}</Result>}
    {message && <Result tone="ok">{message}</Result>}
    <form onSubmit={(event) => void submit(event)}>
      {config.fields.map(([name, label, type, autoComplete]) => <div key={name}>
        <label htmlFor={mode + '-' + name}>{label}</label>
        <input id={mode + '-' + name} name={name} type={type} autoComplete={autoComplete} required />
      </div>)}
      <Button type="submit" disabled={pending}>{config.button}</Button>
    </form>
  </Card>;
}
