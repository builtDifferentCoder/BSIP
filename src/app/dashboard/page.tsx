import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClass, Card, Result } from '@/components/ui';
import { ResourceMaterial } from '@/components/voucher/resource-material';
import { maskCnic } from '@/features/application/schema/cnic';
import { formatMoney } from '@/config/site';
import { candidateRejectionReason, voucherStatuses } from '@/features/voucher/presentation';
import { requirePageUser } from '@/server/auth/session';
import { formatPortalDate, formatPortalTimestamp } from '@/server/voucher/build';
import { voucherService } from '@/server/voucher/service';

export const metadata: Metadata = { title: 'Dashboard' };

export default async function Dashboard() {
  const user = await requirePageUser('/dashboard');
  const dashboard = await (await voucherService()).dashboard(user.id);
  const submitted = dashboard?.applicationStatus === 'submitted';
  const voucher = submitted ? dashboard.voucher : null;
  const reason = voucher && candidateRejectionReason(voucher.status, voucher.rejectionReason);
  const state = submitted ? (dashboard.submittedAt ? 'Submitted on ' + formatPortalDate(dashboard.submittedAt) : 'Submitted') :
    dashboard ? (dashboard.lastSavedAt ? 'Draft — last saved ' + formatPortalTimestamp(dashboard.lastSavedAt) : 'Draft') : 'Not started';

  return <>
    <Card>
      <h2>Dashboard</h2>
      <p>{user.fullName}<br /><span className="muted">{maskCnic(user.cnic)}</span></p>
      <h3>Application</h3>
      <p>{state}</p>
      <Link href="/apply" className={buttonClass()}>
        {submitted ? 'View / update application' : dashboard ? 'Continue application' : 'Start application'}
      </Link>
    </Card>
    {voucher && <Card>
      <h2>Payment Voucher</h2>
      <div className="voucher">Voucher ID {voucher.number}</div>
      <p><b>Amount</b> {formatMoney(voucher.amount)}</p>
      <Result tone={voucherStatuses[voucher.status].tone}>{voucherStatuses[voucher.status].message}
        {reason && <div>Reason: {reason}</div>}
      </Result>
      <Link href="/voucher" className={buttonClass()}>View voucher</Link>
      {voucher.status === 'pending' && <Link href="/voucher#payment-receipt" className={buttonClass('gold')}>Upload receipt</Link>}
      <ResourceMaterial status={voucher.status} posts={voucher.posts} />
    </Card>}
  </>;
}
