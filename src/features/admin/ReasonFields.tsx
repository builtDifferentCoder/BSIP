'use client';

import { useId, useState } from 'react';
import { otherReasonMaxLength, otherReasonMinLength, staffReasons, type ReasonCode } from './reasons';

/** Reason state for the delete and reject dialogs. `input` holds the values to validate and send. */
export function useReason() {
  const [code, setCode] = useState<ReasonCode | ''>('');
  const [text, setText] = useState('');
  function choose(next: ReasonCode | '') {
    setCode(next);
    if (next !== 'OTHER') setText('');
  }
  return { code, text, choose, setText, input: { reasonCode: code, reasonText: code === 'OTHER' ? text : undefined } };
}

export function ReasonFields({ label, reason, disabled }: {
  label: string; reason: ReturnType<typeof useReason>; disabled: boolean;
}) {
  const field = useId();
  return <>
    <label htmlFor={field + '-reason'}>{label}</label>
    <select id={field + '-reason'} required disabled={disabled} value={reason.code}
      onChange={(event) => reason.choose(event.currentTarget.value as ReasonCode | '')}>
      <option value="">Select a reason</option>
      {Object.entries(staffReasons).map(([code, text]) => <option key={code} value={code}>{text}</option>)}
    </select>
    {reason.code === 'OTHER' && <>
      <label htmlFor={field + '-other'}>Please specify the reason</label>
      <textarea id={field + '-other'} rows={4} required minLength={otherReasonMinLength} maxLength={otherReasonMaxLength} disabled={disabled}
        aria-describedby={field + '-other-length'} value={reason.text} onChange={(event) => reason.setText(event.currentTarget.value)} />
      <div id={field + '-other-length'} className="muted">{reason.text.trim().length} / {otherReasonMaxLength} characters</div>
    </>}
  </>;
}
