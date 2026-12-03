import { redirect } from 'next/navigation';
import { applicationService } from '@/server/application/service';
import { requirePageUser } from '@/server/auth/session';

export default async function Voucher() {
  const user = await requirePageUser('/voucher');
  const { voucher } = await (await applicationService()).getMine(user.id);
  if (!voucher) redirect('/apply');
  return <section className="card">
    <h2>Application submitted</h2>
    <p>Your 1Bill voucher number:</p>
    <div className="voucher">{voucher.voucherNo}</div>
    <a href="/apply">View application</a>
  </section>;
}
