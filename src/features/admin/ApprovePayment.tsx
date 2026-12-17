'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Result } from '@/components/ui';
import { ReasonFields, useReason } from './ReasonFields';
import { rejectVoucherSchema } from './rejection';
import type { VerificationView } from '@/server/admin/applicants';

export type PaymentDecision = 'approve' | 'reject' | 'verify-rejected';

export function ApprovePayment({ name, payment, close, onApproved, onConflict, decision = 'approve' }: {
  name: string; payment: { id: string; view: Pick<VerificationView['view'], 'voucherNo' | 'total'> };
  decision?: PaymentDecision; close: () => void;
  onApproved: () => void; onConflict: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reason = useReason();
  const rejection = rejectVoucherSchema.safeParse(reason.input);
  const rejecting = decision === 'reject';
  const verifyingRejected = decision === 'verify-rejected';
  const verb = rejecting ? 'Reject' : verifyingRejected ? 'Mark as verified' : 'Approve';
  const failure = rejecting ? 'Could not reject payment.' : verifyingRejected ? 'Could not verify payment.' : 'Could not approve payment.';
  async function review() {
    if (busy || (rejecting && !rejection.success)) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/vouchers/' + payment.id + (rejecting ? '/reject' : verifyingRejected ? '/verify-rejected' : '/verify'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rejecting ? rejection.data : {}),
      });
      if (response.ok) {
        onApproved();
        close();
        return;
      }
      const body: { error?: { message?: string; fields?: { message: string }[] } } = await response.json();
      setError(body.error?.fields?.[0]?.message ?? body.error?.message ?? failure);
      if (response.status === 409) onConflict();
    } catch {
      setError(failure + ' Try again.');
    } finally {
      setBusy(false);
    }
  }
  return <ConfirmDialog busy={busy} error={error} close={close} save={() => void review()}
    confirmation={{
      title: verifyingRejected ? `Mark ${name}'s payment as verified?` : verb + ' payment for ' + name + '?',
      description: 'Voucher ' + payment.view.voucherNo + ' · ' + payment.view.total + '.' +
        (rejecting ? ' The receipt will be marked rejected.' : verifyingRejected ? '' : ' The application will be marked verified.'),
      button: verb, tone: rejecting ? 'reject' : 'approve', disabled: rejecting && !rejection.success,
    }}>
    {rejecting && <div className="rejection-reason-field">
      <ReasonFields label="Reason for rejection" reason={reason} disabled={busy} />
    </div>}
  </ConfirmDialog>;
}

export function ApprovalSuccess({ tile = false }: { tile?: boolean }) {
  return <Result tone="ok">{tile ? 'Verified by you just now' : 'Payment verified.'}</Result>;
}
