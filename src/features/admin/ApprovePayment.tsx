'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Result } from '@/components/ui';
import type { VerificationView } from '@/server/admin/applicants';

export function ApprovePayment({ name, payment, close, onApproved, onConflict, decision = 'approve' }: {
  name: string; payment: { id: string; view: Pick<VerificationView['view'], 'voucherNo' | 'total'> };
  decision?: 'approve' | 'reject'; close: () => void;
  onApproved: () => void; onConflict: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rejecting = decision === 'reject';
  const verb = rejecting ? 'Reject' : 'Approve';
  const failure = 'Could not ' + decision + ' payment.';
  async function review() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/vouchers/' + payment.id + (rejecting ? '/reject' : '/verify'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
      if (response.ok) {
        onApproved();
        close();
        return;
      }
      const body: { error?: { message?: string } } = await response.json();
      setError(body.error?.message ?? failure);
      if (response.status === 409) onConflict();
    } catch {
      setError(failure + ' Try again.');
    } finally {
      setBusy(false);
    }
  }
  return <ConfirmDialog busy={busy} error={error} close={close} save={() => void review()}
    confirmation={{
      title: verb + ' payment for ' + name + '?',
      description: 'Voucher ' + payment.view.voucherNo + ' · ' + payment.view.total + (rejecting ? '. The receipt will be marked rejected.' : '. The application will be marked verified.'),
      button: verb, tone: rejecting ? 'reject' : 'approve',
    }} />;
}

export function ApprovalSuccess({ tile = false }: { tile?: boolean }) {
  return <Result tone="ok">{tile ? 'Verified by you just now' : 'Payment verified.'}</Result>;
}
