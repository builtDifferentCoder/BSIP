import { notFound } from 'next/navigation';
import { Card } from '@/components/ui';
import { requirePageUser } from '@/server/auth/session';

export default async function Admin() {
  const user = await requirePageUser('/admin');
  if (user.role !== 'admin') notFound();
  return <Card><h2>Admin area — coming later</h2></Card>;
}
