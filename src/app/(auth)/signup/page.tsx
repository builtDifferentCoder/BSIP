import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { loginPath, safeNext } from '@/features/auth/redirect';
import { candidateRegistrationOpen } from '@/lib/env';
import { getSession } from '@/server/auth/session';
import { AuthForm } from '../auth-form';

export const metadata: Metadata = { title: 'Create account' };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  if (await getSession()) redirect('/dashboard');
  const { next } = await searchParams;
  const destination = safeNext(typeof next === 'string' ? next : undefined);
  if (!candidateRegistrationOpen()) redirect(loginPath(destination ?? ''));
  return <AuthForm mode="signup" next={destination} registrationOpen />;
}
