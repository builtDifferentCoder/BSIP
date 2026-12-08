'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { site } from '@/config/site';
import { MAX_FILES_PER_FIELD } from '@/features/application/schema/file-fields';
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

export const removedMessage = 'File removed. Save to keep your changes.';

function PendingFileLink({ file }: { file: File }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    const frame = requestAnimationFrame(() => setUrl(objectUrl));
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);
  return url && <a href={url} target="_blank" rel="noreferrer">View</a>;
}

export type FileFieldProps = {
  path: string;
  label: string;
  accept: string;
  hint?: string;
  pick: (files: File[]) => void;
  remove?: (source: 'saved' | 'pending', index: number) => void;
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

export function FileField({ path, label, accept, hint, pick, remove, pending = [], files = [], status, message, disabled,
  lockedNote, required, multiple, bare, className, style, showRequiredMark = true }: FileFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const saved = pending.length && !multiple ? [] : files;
  const count = saved.length + pending.length;
  const preparing = status?.text === 'Compressing…' || status?.text === 'Preparing…';
  const progress = status?.text.startsWith('Uploading ');
  const editable = !lockedNote;
  const explanation = message ? path + '-error' : undefined;
  const openPicker = () => input.current?.click();
  const rowClass = 'flex flex-wrap items-center gap-x-[10px] gap-y-[4px] mt-[4px]';
  const actionClass = 'btn btn-primary inline-block! w-auto! mt-[0px]! px-[10px]! py-[5px]! text-[13px]! leading-[18px] rounded-[4px]!';
  function actions(source: 'saved' | 'pending', index: number, name: string) {
    if (!editable) return null;
    return <>
      {!multiple && <button type="button" id={path} className={actionClass} disabled={disabled || preparing}
        aria-label={'Replace ' + name} aria-describedby={explanation} onClick={openPicker}>Replace</button>}
      {remove && <button type="button" className="req cursor-pointer border-0 bg-transparent px-[2px] py-[5px] text-[13px] leading-[18px] underline"
        aria-label={'Delete ' + name} disabled={disabled} onClick={() => remove(source, index)}>
        <span aria-hidden="true">🗑︎ </span>Delete
      </button>}
    </>;
  }

  const content = <>
    {!bare && <label htmlFor={editable ? path : undefined}>{label}{required && showRequiredMark && <Required />}</label>}
    {editable && <input ref={input} id={path + '-input'} type="file" accept={accept} multiple={multiple}
      disabled={disabled || preparing} className="sr-only" tabIndex={-1} aria-label={label}
      aria-required={required} aria-invalid={!!message || !!status?.error} aria-describedby={explanation}
      onChange={(event) => {
        pick(Array.from(event.currentTarget.files ?? []));
        event.currentTarget.value = '';
      }} />}
    {saved.map((file, index) => <div key={file.key} className={'muted ' + rowClass}>
      <span className="min-w-0 [overflow-wrap:anywhere]">{file.originalFilename} · {sizeLabel(file.bytes)}</span>
      {file.storageLegacy ? <span>File is being moved — check back later</span> :
        file.viewUrl && <a href={file.viewUrl} target="_blank" rel="noreferrer">View</a>}
      {actions('saved', index, file.originalFilename)}
    </div>)}
    {pending.map((file, index) => <div key={index} className={'muted ' + rowClass}>
      <span className="min-w-0 [overflow-wrap:anywhere]">{file.name} · {sizeLabel(file.size)}</span>
      <PendingFileLink file={file} />
      {actions('pending', index, file.name)}
      {progress && index === pending.length - 1 && <span role="status">{status?.text}</span>}
    </div>)}
    {editable && (!count || multiple) && <div className={rowClass}>
      <button type="button" id={path} className={actionClass} style={bare ? style : undefined}
        disabled={disabled || preparing || count >= MAX_FILES_PER_FIELD} aria-describedby={explanation}
        aria-label={!count ? 'Choose file: ' + label : undefined} onClick={openPicker}>
        {count ? '+ Add another certificate' : 'Choose file'}
      </button>
      {!count && <span className="muted">{hint ?? ((accept.includes('.pdf') ? 'JPG, PNG or PDF' : 'JPG or PNG') + ', up to ' + site.maxUploadMb + ' MB')}</span>}
    </div>}
    {status?.text && (!progress || !pending.length) && <div className="muted mt-[4px]" role={status.error ? 'alert' : 'status'}>{status.text}</div>}
    {lockedNote && <span className="muted">{lockedNote}</span>}
    <FieldMessage path={path} message={message} />
  </>;
  return <div id={lockedNote ? path : undefined} className={bare ? className : 'filebox'}>{content}</div>;
}
