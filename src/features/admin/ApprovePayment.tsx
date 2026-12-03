'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Result } from '@/components/ui';
import type { VerificationView } from '@/server/admin/applicants';

export function ApprovePayment({ name, payment, close, onApproved, onConflict }: {
  name: string; payment: VerificationView; close: () => void;
  onApproved: () => void; onConflict: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function approve() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/vouchers/' + payment.id + '/verify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
      if (response.ok) {
        onApproved();
        close();
        return;
      }
      const body: { error?: { message?: string } } = await response.json();
      setError(body.error?.message ?? 'Could not approve payment.');
      if (response.status === 409) onConflict();
    } catch {
      setError('Could not approve payment. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return <ConfirmDialog busy={busy} error={error} close={close} save={() => void approve()}
    confirmation={{
      title: 'Approve payment for ' + name + '?',
      description: 'Voucher ' + payment.view.voucherNo + ' ? ' + payment.view.total + '. The application will be marked verified.',
      button: 'Approve',
    }} />;
}

export function ApprovalSuccess({ tile = false }: { tile?: boolean }) {
  return <Result tone="ok">{tile ? 'Verified by you just now' : 'Payment verified.'}</Result>;
}
