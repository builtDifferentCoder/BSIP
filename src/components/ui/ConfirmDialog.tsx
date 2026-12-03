'use client';

import { useEffect, useRef } from 'react';

export function ConfirmDialog({ busy, error, close, save, discard }: {
  busy: boolean; error: string; close: () => void; save: () => void; discard: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return <dialog ref={dialog} className="card confirm-dialog"
    aria-labelledby="logout-title" aria-describedby="logout-description"
    onCancel={(event) => { event.preventDefault(); if (!busy) close(); }}
    onClick={(event) => {
      if (event.target !== event.currentTarget || busy) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) close();
    }}>
    <h2 id="logout-title">Save your changes?</h2>
    <p id="logout-description">You have changes that are not saved. If you log out without saving, these changes will be deleted from this device.</p>
    {error && <div className="result no" role="alert">{error}</div>}
    {/* The dialog opens in response to an explicit click. */}
    <button type="button" className="btn btn-navy" autoFocus disabled={busy} onClick={save}>
      {busy ? 'Saving…' : 'Save and log out'}
    </button>
    <button type="button" className="btn btn-outline" disabled={busy} onClick={discard}>Log out without saving</button>
    <button type="button" className="confirm-cancel" disabled={busy} onClick={close}>Cancel</button>
  </dialog>;
}
