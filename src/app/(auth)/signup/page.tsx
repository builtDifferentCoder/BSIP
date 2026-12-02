import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { safeNext } from '@/features/auth/redirect';
import { getSession } from '@/server/auth/session';
import { AuthForm } from '../auth-form';

export const metadata: Metadata = { title: 'Create account' };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  if (await getSession()) redirect('/dashboard');
  const { next } = await searchParams;
  return <AuthForm mode="signup" next={safeNext(typeof next === 'string' ? next : undefined)} />;
}
