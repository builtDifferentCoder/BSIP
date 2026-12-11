import type { InputHTMLAttributes, ReactNode } from 'react';
import { useFieldArray, type FieldArrayPath, type FieldPath, type FieldPathValue } from 'react-hook-form';
import { FieldMessage, Locked, Required, useField } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { valueAtPath } from '../../locked-fields';
import type { DraftValues } from '../../schema/draft';

type Path = FieldPath<DraftValues>;
type Field = { app: ApplicationUI; path: Path; label: string; required?: boolean; bare?: boolean; disabled?: boolean; beforeChange?: () => void };
type Choice = { value: string | number; label: string };

export function setPostField<P extends Path>(app: ApplicationUI, path: P, value: FieldPathValue<DraftValues, P>) {
  const parts = path.split('.');
  for (const [index, part] of parts.entries()) {
    if (!/^\d+$/.test(part)) continue;
    const parent = parts.slice(0, index).join('.') as FieldArrayPath<DraftValues>;
    const entries = app.form.getValues(parent) ?? [];
    const missing = Number(part) + 1 - entries.length;
    if (missing > 0) app.form.setValue(parent, [...entries, ...Array.from({ length: missing }, () => ({}))]);
  }
  app.form.setValue(path, value, { shouldDirty: true, shouldValidate: true });
}

export function usePostRows(app: ApplicationUI, path: FieldArrayPath<DraftValues>, minimum: number, maximum = 100) {
  const { append, remove } = useFieldArray({ control: app.form.control, name: path });
  const current = valueAtPath(app.values, path);
  const length = Array.isArray(current) ? current.length : 0;
  // Keep the same key when a displayed starter row first receives data.
  const rows = Array.from({ length: Math.max(minimum, length) }, (_, index) => index);
  const add = () => {
    const existing = app.form.getValues(path)?.length ?? 0;
    append(Array.from({ length: Math.max(1, minimum + 1 - existing) }, () => ({})), { shouldFocus: false });
    app.invalidate();
  };
  return { rows, add, remove: (index: number, removeFrom = minimum) => {
    if (index < removeFrom || app.busy || !app.ready) return;
    remove(index);
    app.invalidate();
  }, disabled: rows.length >= maximum || app.busy || !app.ready };
}

export function PostInput({ app, path, label, required, bare, disabled: disabledByRow, beforeChange, afterChange, ...props }: Field &
  Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'placeholder' | 'maxLength' | 'inputMode' | 'min' | 'max' | 'step' | 'className' | 'style' | 'aria-describedby'> &
  { afterChange?: () => void }) {
  const { locked, message, disabled } = useField({ app, path });
  const value = valueAtPath(app.values, path);
  const control = <>
    {!bare && <label htmlFor={path}>{label}{required && <Required />}</label>}
    <input {...props} id={path} aria-label={bare ? label : undefined} aria-required={required} aria-invalid={!!message}
      aria-describedby={[props['aria-describedby'], message && path + '-error'].filter(Boolean).join(' ') || undefined}
      disabled={disabled || disabledByRow} value={typeof value === 'string' || typeof value === 'number' ? value : ''}
      onChange={(event) => {
        beforeChange?.();
        const { value: text, valueAsNumber, type } = event.currentTarget;
        setPostField(app, path, type === 'number' ? (Number.isFinite(valueAsNumber) ? valueAsNumber : undefined) : text);
        afterChange?.();
      }} />
    {locked && <Locked />}
    <FieldMessage path={path} message={message} />
  </>;
  return bare ? control : <div>{control}</div>;
}

export function PostSelect({ app, path, label, required, bare, disabled: disabledByRow, choices, beforeChange, className, blank = '— Select —' }: Field & {
  choices: readonly (string | Choice)[]; className?: string; blank?: string | false;
}) {
  const { locked, message, disabled } = useField({ app, path });
  const current = valueAtPath(app.values, path);
  const control = <>
    {!bare && <label htmlFor={path}>{label}{required && <Required />}</label>}
    <select id={path} aria-label={bare ? label : undefined} aria-required={required} aria-invalid={!!message}
      aria-describedby={message ? path + '-error' : undefined} disabled={disabled || disabledByRow} className={className}
      value={typeof current === 'string' || typeof current === 'number' ? current : (blank === false ? 0 : '')}
      onChange={(event) => {
        beforeChange?.();
        setPostField(app, path, blank === false ? Number(event.currentTarget.value) : event.currentTarget.value || undefined);
      }}>
      {blank !== false && <option value="">{blank}</option>}
      {choices.map((item) => {
        const { value, label } = typeof item === 'string' ? { value: item, label: item } : item;
        return <option key={value} value={value}>{label}</option>;
      })}
    </select>
    {locked && <Locked />}
    <FieldMessage path={path} message={message} />
  </>;
  return bare ? control : <div>{control}</div>;
}

export function PostRadio({ app, path, label, choice, first, beforeChange }: {
  app: ApplicationUI; path: Path; label: string; choice: string; first?: boolean; beforeChange?: () => void;
}) {
  const { message, disabled } = useField({ app, path });
  return <input type="radio" id={first ? path : path + '-' + choice} name={path} value={choice}
    aria-label={label} aria-describedby={message ? path + '-error' : undefined}
    disabled={disabled} checked={valueAtPath(app.values, path) === choice}
    onChange={() => { beforeChange?.(); setPostField(app, path, choice); }} />;
}

export function RadioLine({ app, path, label, choices }: {
  app: ApplicationUI; path: Path; label: string; choices: readonly (string | Choice)[];
}) {
  const { locked, message } = useField({ app, path });
  return <>
    <div className="radioline" role="group" aria-label={label}>
      {choices.map((item, index) => {
        const choice = typeof item === 'string' ? item : String(item.value);
        const text = typeof item === 'string' ? item : item.label;
        return <label key={choice}><PostRadio app={app} path={path} label={text} choice={choice} first={index === 0} /> {text}</label>;
      })}
    </div>
    {locked && <Locked />}
    <FieldMessage path={path} message={message} />
  </>;
}

export function CheckInput({ app, path, label, beforeChange, afterChange, className }: Field & {
  afterChange?: (checked: boolean) => void; className?: string;
}) {
  const { message, disabled } = useField({ app, path });
  return <input id={path} type="checkbox" className={className} aria-label={label} aria-invalid={!!message}
    aria-describedby={message ? path + '-error' : undefined} disabled={disabled} checked={valueAtPath(app.values, path) === true}
    onChange={(event) => {
      const { checked } = event.currentTarget;
      beforeChange?.();
      setPostField(app, path, checked);
      afterChange?.(checked);
    }} />;
}

export function CheckLine(props: Field & { afterChange?: (checked: boolean) => void }) {
  const { locked, message } = useField(props);
  return <>
    <div className="checkline">
      <CheckInput {...props} />
      <label htmlFor={props.path}>{props.label}{props.required && <Required />}</label>
    </div>
    {locked && <Locked />}
    <FieldMessage path={props.path} message={message} />
  </>;
}

export function AcademicTable({ headers, children, className }: {
  headers: ReactNode[]; children: ReactNode; className?: string;
}) {
  return <table className={className ? 'acad ' + className : 'acad'}>
    <thead><tr>{headers.map((header, index) => <th scope="col" key={index}>{header}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table>;
}

export function AddRow({ children, disabled, add }: { children: string; disabled: boolean; add: () => void }) {
  return <button type="button" className="btn btn-gold" style={{ marginTop: 8 }} disabled={disabled} onClick={add}>{children}</button>;
}
