'use client';

import type { CSSProperties } from 'react';
import type { FileRef } from '@/features/application/schema/file-ref';

export function Required() {
  return <> <span className="req" aria-hidden="true">*</span></>;
}

export function FieldMessage({ path, message }: { path: string; message?: string }) {
  return message ? <p id={path + '-error'} className="muted req" role="alert">{message}</p> : null;
}

function sizeLabel(bytes: number) {
  return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}

export type FileFieldProps = {
  path: string;
  label: string;
  accept: string;
  pick: (files: File[]) => void;
  pending?: File[];
  files?: FileRef[];
  status?: { text: string; error?: boolean };
  message?: string;
  disabled?: boolean;
  lockedNote?: string;
  required?: boolean;
  multiple?: boolean;
  bare?: boolean;
  className?: string;
  style?: CSSProperties;
  showRequiredMark?: boolean;
};

export function FileField({ path, label, accept, pick, pending = [], files = [], status, message, disabled,
  lockedNote, required, multiple, bare, className, style, showRequiredMark = true }: FileFieldProps) {
  const content = <>
    {!bare && (lockedNote ? <label>{label}{required && showRequiredMark && <Required />}</label> :
      <label htmlFor={path}>{label}{required && showRequiredMark && <Required />}</label>)}
    {!lockedNote && <input type="file" id={path} accept={accept} multiple={multiple} disabled={disabled} className={className} style={style}
      aria-label={bare ? label : undefined}
      aria-required={required} aria-invalid={!!message || !!status?.error}
      aria-describedby={message ? path + '-error' : undefined} onChange={(event) => {
        pick(Array.from(event.currentTarget.files ?? []));
        event.currentTarget.value = '';
      }} />}
    {(!pending.length || multiple) && files.map((file) => <div key={file.publicId} className="muted">
      {file.originalFilename} · {sizeLabel(file.bytes)}{' '}
      <a href={file.secureUrl} target="_blank" rel="noreferrer">View</a>
    </div>)}
    {pending.map((file, index) => <div key={index} className="muted">{file.name} · {sizeLabel(file.size)}</div>)}
    {status?.text && <div className="muted" role={status.error ? 'alert' : 'status'}>{status.text}</div>}
    {lockedNote && <span className="muted">{lockedNote}</span>}
    <FieldMessage path={path} message={message} />
  </>;
  return bare ? (lockedNote ? <div id={path}>{content}</div> : content) :
    <div className="filebox" id={lockedNote ? path : undefined}>{content}</div>;
}
