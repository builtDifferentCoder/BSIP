import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { loadPasswordResetEnv, publicEnv } from '@/lib/env';
import { getSession } from '@/server/auth/session';
import { PasswordRecovery } from './password-recovery';

export const metadata: Metadata = { title: 'Reset your password' };

export default async function ForgotPasswordPage() {
  if (await getSession()) redirect('/dashboard');
  return <PasswordRecovery ttl={loadPasswordResetEnv().PASSWORD_RESET_TOKEN_TTL_MINUTES}
    phone={publicEnv.NEXT_PUBLIC_QUERIES_PHONE} />;
}
