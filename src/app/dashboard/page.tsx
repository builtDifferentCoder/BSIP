import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClass, Card } from '@/components/ui';
import { LogoutLink } from '@/components/auth/logout-link';
import { requirePageUser } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Dashboard' };

export default async function Dashboard() {
  const user = await requirePageUser('/dashboard');
  return <Card>
    <h2>Dashboard</h2>
    <p>{user.fullName}</p>
    <Link href="/apply" className={buttonClass()}>Start application</Link>
    <LogoutLink className={buttonClass()} />
  </Card>;
}
