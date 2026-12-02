import type { Metadata } from 'next';
import { AuthForm } from '../auth-form';

export const metadata: Metadata = { title: 'Log in' };

export default function LogInPage() {
  return <AuthForm mode="login" />;
}
