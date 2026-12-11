'use client';

import { useId, type ReactNode } from 'react';
import { ModalDialog } from './ModalDialog';

export function ConfirmDialog({ busy, error, close, save, discard, confirmation, children }: {
  busy: boolean; error: string; close: () => void; save: () => void; discard?: () => void;
  children?: ReactNode;
  confirmation?: { title: string; description: ReactNode; button: string; tone?: 'approve' | 'reject'; disabled?: boolean; busyLabel?: string };
}) {
  const titleId = useId();
  const descriptionId = useId();
  return <ModalDialog className="card confirm-dialog" titleId={titleId} descriptionId={descriptionId} onClose={close} busy={busy}>
    <h2 id={titleId}>{confirmation?.title ?? 'Save your changes?'}</h2>
    <p id={descriptionId}>{confirmation?.description ??
      'You have changes that are not saved. If you log out without saving, these changes will be deleted from this device.'}</p>
    {children}
    {error && <div className="result no" role="alert">{error}</div>}
    {/* The dialog opens in response to an explicit click. */}
    <button type="button" className={confirmation ? 'btn btn-' + (confirmation.tone ?? 'approve') : 'btn btn-primary'} autoFocus={!confirmation} disabled={busy || confirmation?.disabled} onClick={save}>
      {busy ? confirmation?.busyLabel ?? 'Saving…' : confirmation?.button ?? 'Save and log out'}
    </button>
    {discard && <button type="button" className="btn btn-outline" disabled={busy} onClick={discard}>Log out without saving</button>}
    <button type="button" className="confirm-cancel" autoFocus={Boolean(confirmation)} disabled={busy} onClick={close}>Cancel</button>
  </ModalDialog>;
}
