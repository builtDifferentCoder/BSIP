import { forwardRef, useId, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';

export type FieldText = {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
};

export function RequiredLabel({ label, required }: { label: ReactNode; required?: boolean }) {
  return <>{label}{required ? (
    <> <span aria-hidden="true" className="required-mark">*</span><span className="sr-only"> (required)</span></>
  ) : <span className="field-optional"> (optional)</span>}</>;
}

export function describedBy(id: string, hint?: ReactNode, error?: string, extra?: string) {
  return [hint ? `${id}-hint` : '', error ? `${id}-error` : '', extra].filter(Boolean).join(' ') || undefined;
}

export function FieldHint({ id, hint }: { id: string; hint?: ReactNode }) {
  return hint ? <p className="field-hint" id={`${id}-hint`}>{hint}</p> : null;
}

export function FieldError({ id, error }: { id: string; error?: string }) {
  return error ? (
    <p className="field-error" id={`${id}-error`}>
      <CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" />
      <span>{error}</span>
    </p>
  ) : null;
}

export function FieldFrame({
  id, label, hint, error, required, children,
}: FieldText & { id: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}><RequiredLabel label={label} required={required} /></label>
      <FieldHint id={id} hint={hint} />
      {children}
      <FieldError id={id} error={error} />
    </div>
  );
}

type TextFieldProps = FieldText & ComponentPropsWithoutRef<'input'>;

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { id, label, hint, error, required, className, 'aria-describedby': extra, ...input }, ref,
) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <FieldFrame id={fieldId} label={label} hint={hint} error={error} required={required}>
      <input
        {...input}
        id={fieldId}
        ref={ref}
        required={required}
        className={['field-control', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : input['aria-invalid']}
        aria-describedby={describedBy(fieldId, hint, error, extra)}
      />
    </FieldFrame>
  );
});

export const DateField = forwardRef<HTMLInputElement, Omit<TextFieldProps, 'type'>>(function DateField(props, ref) {
  return <TextField {...props} ref={ref} type="date" />;
});

type SelectProps = FieldText & ComponentPropsWithoutRef<'select'>;

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { id, label, hint, error, required, className, 'aria-describedby': extra, ...select }, ref,
) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <FieldFrame id={fieldId} label={label} hint={hint} error={error} required={required}>
      <select
        {...select}
        id={fieldId}
        ref={ref}
        required={required}
        className={['field-control', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : select['aria-invalid']}
        aria-describedby={describedBy(fieldId, hint, error, extra)}
      />
    </FieldFrame>
  );
});
