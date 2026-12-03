'use client';

import { useId, useState } from 'react';
import { VoucherPreview } from '@/app/voucher/voucher-preview';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { formatMoney } from '@/config/site';
import type { VerificationView } from '@/server/admin/applicants';
import { adminDate } from './format';

type Receipt = NonNullable<VerificationView['receipt']>;

function ReceiptImage({ receipt, onError, style }: {
  receipt: Receipt; onError: () => void; style?: React.CSSProperties;
}) {
  // Browser-loaded private assets use their expiring delivery URL.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={receipt.previewUrl ?? receipt.viewUrl} onError={onError} style={style}
    referrerPolicy="no-referrer" alt="Uploaded payment receipt" loading="lazy" />;
}

function ReceiptViewer({ receipt }: { receipt: Receipt }) {
  const title = useId();
  const [opened, setOpened] = useState(false);
  const [failed, setFailed] = useState(false);
  const [scale, setScale] = useState(1);
  const [angle, setAngle] = useState(0);
  const pdf = receipt.format === 'pdf';
  const hasImage = !failed && Boolean(receipt.previewUrl);
  function show() {
    setScale(1);
    setAngle(0);
    setOpened(true);
  }

  return <>
    {hasImage && <button type="button" className="receipt-open" aria-label="Enlarge receipt" onClick={show}>
      <ReceiptImage receipt={receipt} onError={() => setFailed(true)} />
    </button>}
    {!hasImage && pdf && <p className="muted">Open the PDF to view the uploaded receipt.</p>}
    {!hasImage && !pdf && <p className="muted">The preview could not be loaded.</p>}
    {(pdf || !hasImage) && <a href={receipt.viewUrl} target="_blank" rel="noreferrer">{pdf ? 'View PDF' : 'Open original'}</a>}
    {opened && <ModalDialog className="card receipt-dialog" titleId={title} onClose={() => setOpened(false)}>
      <div className="admin-dialog-header">
        <h2 id={title}>Uploaded receipt</h2>
        <button type="button" className="btn btn-outline" onClick={() => setOpened(false)}>Close</button>
      </div>
      <div className="admin-controls">
        <Button onClick={() => setScale((value) => Math.min(value + 0.25, 4))} disabled={scale >= 4}>Zoom in</Button>
        <Button onClick={() => setScale((value) => Math.max(value - 0.25, 0.5))} disabled={scale <= 0.5}>Zoom out</Button>
        <Button onClick={() => setAngle((value) => (value + 90) % 360)}>Rotate 90°</Button>
        <a href={receipt.viewUrl} target="_blank" rel="noreferrer">Open original</a>
      </div>
      <div className="receipt-scroll">
        {hasImage && <ReceiptImage receipt={receipt} onError={() => setFailed(true)}
          style={{ transform: 'rotate(' + angle + 'deg)', width: scale * 100 + '%' }} />}
      </div>
    </ModalDialog>}
  </>;
}

export function VoucherVerificationPanel({ verification }: { verification: VerificationView }) {
  const { receipt, view } = verification;
  return <>
    <div className="verification-grid">
      <section>
        <h3>Voucher issued</h3>
        <VoucherPreview view={view} compact />
        <p><a href={'/api/admin/vouchers/' + verification.id + '/pdf'}>Download voucher PDF</a></p>
      </section>
      <section>
        <h3>Receipt uploaded</h3>
        {!receipt ? <p>No receipt uploaded yet</p> : <>
          <ReceiptViewer receipt={receipt} />
          <dl className="voucher-details receipt-details">
            <div><dt>Transaction / reference no.</dt><dd>{receipt.transactionRef}</dd></div>
            <div><dt>Amount paid</dt><dd>{formatMoney(receipt.paidAmount)}</dd></div>
            <div><dt>Date paid</dt><dd>{receipt.paidOn}</dd></div>
            <div><dt>Payment channel</dt><dd>{receipt.paymentChannel}</dd></div>
            <div><dt>Uploaded at</dt><dd>{adminDate(receipt.receiptSubmittedAt)}</dd></div>
          </dl>
        </>}
      </section>
    </div>
    {receipt && <section className="notebox">
      <strong>Check against voucher</strong>
      <ul className="receipt-checks">
        <li>{receipt.checks.amountMatches ? '✓' : '✗'} Amount paid covers voucher total ({formatMoney(receipt.paidAmount)} of {view.total})</li>
        <li>{receipt.checks.dateMatches ? '✓' : '✗'} Paid on or after the voucher issue date</li>
        <li>{receipt.checks.uniqueReference ? '✓' : '✗'} Transaction reference used only once</li>
        <li>Receipt uploaded {receipt.checks.elapsedDays} {receipt.checks.elapsedDays === 1 ? 'day' : 'days'} ago</li>
      </ul>
      <p className="muted">Confirm the bank account number, amount and voucher ID against the uploaded receipt before approving.</p>
    </section>}
    {view.status === 'verified' && <p>Verified by {verification.verifiedByName ?? 'Admin'} on {adminDate(verification.verifiedAt)}</p>}
  </>;
}
