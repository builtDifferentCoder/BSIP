import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buttonClass, Card, Result } from '@/components/ui';
import { ResourceMaterial } from '@/components/voucher/resource-material';
import { formatMoney } from '@/config/site';
import { TechnicalQualificationDetails } from '@/features/application/cards/post-specific/technical-qualification-details';
import { voucherStatuses } from '@/features/voucher/presentation';
import { requirePageUser } from '@/server/auth/session';
import { formatPortalDate } from '@/server/voucher/build';
import { voucherService } from '@/server/voucher/service';
import { ReceiptForm } from './receipt-form';
import { VoucherDetails, VoucherImportantNote, VoucherPreview } from './voucher-preview';

export const metadata: Metadata = { title: 'Payment Voucher' };

export default async function VoucherPage() {
  const user = await requirePageUser('/voucher');
  const voucher = await (await voucherService()).getMine(user.id, true, true);
  if (!voucher) redirect('/apply');
  const { view, receipt, receiptConfig } = voucher;
  const status = voucherStatuses[view.status];

  return <>
    <Card>
      <h2>Payment Voucher</h2>
      <Result tone={status.tone}>{status.message}
        {voucher.rejectionReason && <div>Reason: {voucher.rejectionReason}</div>}
      </Result>
      <ResourceMaterial status={view.status} posts={voucher.selectedPostKeys} />
      <VoucherPreview view={view} />
      {voucher.technicalQualification && <dl className="voucher-details">
        <TechnicalQualificationDetails technical={voucher.technicalQualification} certificate={voucher.technicalCertificate} />
      </dl>}
      <a href="/api/vouchers/me/pdf" className={buttonClass('gold')} download>Download Voucher (PDF)</a>
      <p className="muted"><Link href="/apply">View application</Link></p>
    </Card>
    {view.status === 'pending' && <>
      <VoucherImportantNote note={view.importantNote} />
      <ReceiptForm userId={user.id} config={receiptConfig} />
    </>}
    {receipt && <Card id="payment-receipt">
      <h2>Payment Receipt</h2>
      <VoucherDetails fields={[
        { label: 'Transaction / reference no.', value: receipt.transactionRef },
        { label: 'Amount paid', value: formatMoney(receipt.paidAmount) },
        { label: 'Date paid', value: formatPortalDate(receipt.paidOn) },
        { label: 'Payment channel', value: receipt.paymentChannel },
        { label: 'Receipt submitted on', value: formatPortalDate(receipt.receiptSubmittedAt) },
      ]} />
      {receipt.storageLegacy ? <p className="muted">File is being moved — check back later</p> :
        <a href={receipt.viewUrl} target="_blank" rel="noreferrer">View receipt</a>}
    </Card>}
  </>;
}
