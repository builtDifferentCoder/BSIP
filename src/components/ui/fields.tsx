import { forwardRef, useId, type ComponentPropsWithoutRef, type ReactNode } from 'react';

type FieldText = { label: ReactNode; hint?: ReactNode; error?: string };

function FieldFrame({
  id, label, hint, error, required, children,
}: FieldText & { id: string; required?: boolean; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id}>{label}{required && <> <span className="req" aria-hidden="true">*</span></>}</label>
      {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
      {children}
      {error && <p className="result warn" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

function describedBy(id: string, hint?: ReactNode, error?: string, extra?: string) {
  return [hint ? `${id}-hint` : '', error ? `${id}-error` : '', extra].filter(Boolean).join(' ') || undefined;
}

type TextFieldProps = FieldText & ComponentPropsWithoutRef<'input'>;

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { id, label, hint, error, required, 'aria-describedby': extra, ...input }, ref,
) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <FieldFrame id={fieldId} label={label} hint={hint} error={error} required={required}>
      <input
        {...input} id={fieldId} ref={ref} required={required}
        aria-invalid={error ? true : input['aria-invalid']}
        aria-describedby={describedBy(fieldId, hint, error, extra)}
      />
    </FieldFrame>
  );
});
