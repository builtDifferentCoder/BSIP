'use client';

import { useEffect, useId, useState } from 'react';
import { VoucherPreview } from '@/app/voucher/voucher-preview';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { Result } from '@/components/ui';
import { formatMoney } from '@/config/site';
import type { adminReceipt, VerificationView } from '@/server/admin/applicants';
import { adminDate } from './format';
import { fileMovingMessage } from '@/features/application/schema/file-ref';

type Receipt = NonNullable<Awaited<ReturnType<typeof adminReceipt>>>;

function ReceiptImage({ receipt, onError, style }: {
  receipt: Receipt; onError: () => void; style?: React.CSSProperties;
}) {
  // Browser-loaded private assets use their expiring delivery URL.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={receipt.previewUrl ?? receipt.viewUrl} onError={onError} style={style}
    referrerPolicy="no-referrer" alt="Uploaded payment receipt" loading="lazy" />;
}

function ReceiptViewer({ receipt }: { receipt: Receipt }) {
  const [opened, setOpened] = useState(false);
  const [failed, setFailed] = useState(false);
  const hasImage = !failed && Boolean(receipt.previewUrl);
  if (receipt.storageLegacy) return <p className="muted">{fileMovingMessage}</p>;
  if (receipt.pdfUrl) return <>
    <p><a href={receipt.pdfUrl} target="_blank" rel="noreferrer">View PDF</a></p>
    <iframe className="receipt-pdf receipt-pdf-desktop" title="Uploaded receipt PDF" src={receipt.pdfUrl} loading="lazy" referrerPolicy="no-referrer" />
  </>;
  return <>
    {hasImage && <button type="button" className="receipt-open" aria-label="Enlarge receipt" onClick={() => setOpened(true)}>
      <ReceiptImage receipt={receipt} onError={() => setFailed(true)} />
    </button>}
    {!hasImage && <Button onClick={() => setOpened(true)}>View receipt</Button>}
    {opened && <ReceiptDialog receipt={receipt} close={() => setOpened(false)} />}
  </>;
}

function ReceiptDialog({ receipt, error, close }: { receipt?: Receipt; error?: string; close: () => void }) {
  const title = useId();
  const [failed, setFailed] = useState(false);
  const [scale, setScale] = useState(1);
  const [angle, setAngle] = useState(0);
  const hasImage = receipt?.previewUrl && !failed;
  return <ModalDialog className="card receipt-dialog" titleId={title} onClose={close}>
    <div className="admin-dialog-header">
      <h2 id={title}>Uploaded receipt</h2>
      <button type="button" className="btn btn-outline" onClick={close}>Close</button>
    </div>
    {error ? <Result tone="no">{error}</Result> : !receipt ? <p role="status">Loading receipt…</p> :
      receipt.storageLegacy ? <p className="muted">{fileMovingMessage}</p> : <>
      <div className="admin-controls">
        {hasImage && <>
          <Button onClick={() => setScale((value) => Math.min(value + 0.25, 4))} disabled={scale >= 4}>Zoom in</Button>
          <Button onClick={() => setScale((value) => Math.max(value - 0.25, 0.5))} disabled={scale <= 0.5}>Zoom out</Button>
          <Button onClick={() => setAngle((value) => (value + 90) % 360)}>Rotate 90°</Button>
        </>}
        <a href={receipt.viewUrl} target="_blank" rel="noreferrer">{receipt.pdfUrl ? 'View PDF' : 'Open original'}</a>
      </div>
      <div className="receipt-scroll">
        {hasImage ? <ReceiptImage receipt={receipt} onError={() => setFailed(true)}
          style={{ transform: 'rotate(' + angle + 'deg)', width: scale * 100 + '%' }} />
          : receipt.pdfUrl ? <iframe className="receipt-pdf" title="Uploaded receipt PDF" src={receipt.pdfUrl} />
          : <p className="muted">The preview could not be loaded. Open the original to view the receipt.</p>}
      </div>
    </>}
  </ModalDialog>;
}

export function ApplicantReceiptDialog({ voucherId, close }: { voucherId: string; close: () => void }) {
  const [receipt, setReceipt] = useState<Receipt>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/admin/vouchers/' + voucherId + '/receipt', { signal: controller.signal });
        const data: { receipt?: Receipt; error?: { message?: string } } = await response.json();
        if (!response.ok || !data.receipt) throw new Error(data.error?.message ?? 'Could not load the receipt.');
        if (!controller.signal.aborted) setReceipt(data.receipt);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load the receipt.');
      }
    }
    void load();
    return () => controller.abort();
  }, [voucherId]);
  return <ReceiptDialog receipt={receipt} error={error} close={close} />;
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
    {verification.rejectionReason && <p><strong>Reason for rejection</strong><br />{verification.rejectionReason}</p>}
    {view.status === 'verified' && <p>Verified by {verification.verifiedByName ?? 'Admin'} on {adminDate(verification.verifiedAt)}</p>}
  </>;
}
