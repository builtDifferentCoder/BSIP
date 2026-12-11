'use client';

import { useId, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Result } from '@/components/ui';
import { formatMoney } from '@/config/site';
import { cnicSchema } from '@/features/application/schema/cnic';
import { deleteApplicantSchema, hasPaymentRecord } from './delete-applicant';
import { statusColors, type ApplicantStatus } from './status-colors';

export type ApplicantToDelete = {
  id: string; name: string; cnic: string | null; status: ApplicantStatus;
  voucherNo: string | null; amount: number | null;
};

export function DeleteApplicantDialog({ applicant, close, onDeleted }: {
  applicant: ApplicantToDelete; close: () => void; onDeleted: (filesPending: number) => void;
}) {
  const field = useId();
  const [reason, setReason] = useState('');
  const [confirmCnic, setConfirmCnic] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const expected = cnicSchema.safeParse(applicant.cnic);
  const input = deleteApplicantSchema.safeParse({ reason, confirmCnic });
  const valid = expected.success && input.success && expected.data === input.data.confirmCnic;

  async function remove() {
    if (busy || !valid) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/applicants/' + encodeURIComponent(applicant.id), {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input.data),
      });
      const result: { filesPending?: number; error?: { message?: string } } = await response.json();
      if (!response.ok) {
        setError(result.error?.message ?? 'Could not delete the applicant.');
        return;
      }
      onDeleted(result.filesPending ?? 0);
    } catch {
      setError('Could not confirm the result. Refresh Applicants before trying again.');
    } finally {
      setBusy(false);
    }
  }

  return <ConfirmDialog busy={busy} error={error} close={close} save={() => void remove()} confirmation={{
    title: 'Delete applicant permanently?',
    description: `This deletes ${applicant.name}'s account, application, voucher and all uploaded files. This cannot be undone.`,
    button: 'Delete permanently', tone: 'reject', disabled: !valid, busyLabel: 'Deleting…',
  }}>
    {hasPaymentRecord(applicant.status) && <Result tone="warn">
      This applicant has a payment record (voucher {applicant.voucherNo ?? '—'}, {applicant.amount === null ? '—' : formatMoney(applicant.amount)}, {statusColors[applicant.status].label}).
    </Result>}
    <div className="rejection-reason-field">
      <label htmlFor={field + '-reason'}>Reason for deletion</label>
      <textarea id={field + '-reason'} rows={4} required minLength={10} maxLength={500} disabled={busy}
        value={reason} onChange={(event) => setReason(event.currentTarget.value)} />
      <label htmlFor={field + '-cnic'}>Type the applicant&apos;s CNIC to confirm</label>
      <input id={field + '-cnic'} required inputMode="numeric" autoComplete="off" disabled={busy}
        value={confirmCnic} onChange={(event) => setConfirmCnic(event.currentTarget.value)} />
      {!expected.success && <p className="muted">This applicant has no valid CNIC on record.</p>}
    </div>
  </ConfirmDialog>;
}
