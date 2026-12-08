'use client';

import { useRef, useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Card, Result, TextField } from '@/components/ui';
import { resetPasswordSchema, verifyIdentitySchema } from '@/features/application/schema/auth';
import { formatCnic } from '@/features/application/schema/cnic';
import type { AuthError } from '@/features/auth/types';

async function post(path: 'verify' | 'reset', values: object): Promise<AuthError | undefined> {
  try {
    const response = await fetch('/api/auth/password/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values),
    });
    if (response.ok) return;
    return ((await response.json()) as { error: AuthError }).error;
  } catch {
    return { code: 'CONNECTION_ERROR', message: 'Could not connect to the portal. Try again.' };
  }
}

function VerifyForm({ onVerified, expired, phone }: { onVerified: () => void; expired?: string; phone: string }) {
  const pending = useRef(false);
  const [showExpired, setShowExpired] = useState(Boolean(expired));
  const { control, register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(verifyIdentitySchema),
    defaultValues: { cnic: '', mobile: '' },
  });
  const { field: cnic } = useController({ control, name: 'cnic' });

  async function submit(values: { cnic: string; mobile: string }) {
    if (pending.current) return;
    pending.current = true;
    try {
      const error = await post('verify', values);
      if (!error) return onVerified();
      for (const field of error.fields ?? []) {
        if (field.path === 'cnic' || field.path === 'mobile') setError(field.path, { message: field.message });
      }
      setError('root', { type: error.code, message: error.message });
    } finally {
      pending.current = false;
    }
  }

  return <>
    <Card className="auth-card">
      <h2>Reset your password</h2>
      <p className="hint">Enter the CNIC and mobile number you used when you created your account.</p>
      <form method="post" noValidate onSubmit={(event) => { setShowExpired(false); void handleSubmit(submit)(event); }}>
        <TextField {...cnic} label="CNIC number" inputMode="numeric" autoComplete="username" placeholder="35202-1234567-1"
          required error={errors.cnic?.message} onChange={(event) => cnic.onChange(formatCnic(event.target.value))} />
        <TextField label="Mobile number" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="03001234567"
          required error={errors.mobile?.message} {...register('mobile')} />
        {showExpired && <Result tone="warn">{expired}</Result>}
        {errors.root?.message && <Result tone={errors.root.type === 'RESET_THROTTLED' ? 'warn' : 'no'}>{errors.root.message}</Result>}
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Verifying…' : 'Verify'}</Button>
      </form>
    </Card>
    <p className="auth-card muted">Can&apos;t remember the mobile number on your account? Call {phone} for help.</p>
  </>;
}

function ResetForm({ onExpired, ttl }: { onExpired: (message: string) => void; ttl: number }) {
  const pending = useRef(false);
  const [show, setShow] = useState(false);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  async function submit(values: { password: string; confirmPassword: string }) {
    if (pending.current) return;
    pending.current = true;
    try {
      const error = await post('reset', values);
      if (!error) {
        window.location.replace('/login?reset=1');
        return;
      }
      if (error.code === 'RESET_EXPIRED') return onExpired(error.message);
      for (const field of error.fields ?? []) {
        if (field.path === 'password' || field.path === 'confirmPassword') setError(field.path, { message: field.message });
      }
      setError('root', { message: error.message });
    } finally {
      pending.current = false;
    }
  }

  return <Card className="auth-card">
    <h2>Choose a new password</h2>
    <p className="muted">This step expires in {ttl} minutes.</p>
    <form method="post" noValidate onSubmit={(event) => void handleSubmit(submit)(event)}>
      <TextField label="New password" type={show ? 'text' : 'password'} autoComplete="new-password" required
        aria-describedby="password-rules" error={errors.password?.message} {...register('password')} />
      <ul id="password-rules" className="hint">
        <li>Use at least 8 characters and include a letter and a number.</li>
        <li>Use a password of at most 72 bytes.</li>
      </ul>
      <TextField label="Confirm password" type={show ? 'text' : 'password'} autoComplete="new-password" required
        error={errors.confirmPassword?.message} {...register('confirmPassword')} />
      <label className="checkline">
        <input type="checkbox" checked={show} onChange={(event) => setShow(event.currentTarget.checked)} /> Show passwords
      </label>
      {errors.root?.message && <Result tone="no">{errors.root.message}</Result>}
      <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Changing password…' : 'Change password'}</Button>
    </form>
  </Card>;
}

export function PasswordRecovery({ ttl, phone }: { ttl: number; phone: string }) {
  const [verified, setVerified] = useState(false);
  const [expired, setExpired] = useState<string>();
  return verified
    ? <ResetForm ttl={ttl} onExpired={(message) => { setExpired(message); setVerified(false); }} />
    : <VerifyForm phone={phone} expired={expired} onVerified={() => setVerified(true)} />;
}
