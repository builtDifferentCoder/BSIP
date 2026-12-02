import { redirect } from 'next/navigation';
import { requirePageUser } from '@/server/auth/session';

export default async function Voucher() {
  await requirePageUser('/voucher');
  redirect('/apply');
}
