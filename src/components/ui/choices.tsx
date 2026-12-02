import { forwardRef, useId, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { describedBy, FieldError, FieldHint, RequiredLabel, type FieldText } from './fields';

type CheckboxProps = FieldText & Omit<ComponentPropsWithoutRef<'input'>, 'type'>;

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { id, label, hint, error, required, 'aria-describedby': extra, ...input }, ref,
) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <div className="field">
      <FieldHint id={fieldId} hint={hint} />
      <label className="choice" htmlFor={fieldId}>
        <input
          {...input}
          id={fieldId}
          ref={ref}
          type="checkbox"
          required={required}
          aria-invalid={error ? true : input['aria-invalid']}
          aria-describedby={describedBy(fieldId, hint, error, extra)}
        />
        <span><RequiredLabel label={label} required={required} /></span>
      </label>
      <FieldError id={fieldId} error={error} />
    </div>
  );
});

export type ChoiceOption = { value: string; label: ReactNode; disabled?: boolean };

type ChoiceGroupProps = FieldText & {
  id?: string;
  name: string;
  options: readonly ChoiceOption[];
  required?: boolean;
  disabled?: boolean;
  onBlur?: () => void;
  'data-preview-focus'?: string;
};

type RadioGroupProps = ChoiceGroupProps & { value: string; onChange: (value: string) => void };
type CheckboxGroupProps = ChoiceGroupProps & { value: readonly string[]; onChange: (value: string[]) => void };

function ChoiceFrame({
  id, label, hint, error, required, disabled, children,
}: Omit<ChoiceGroupProps, 'name' | 'options'> & { id: string; children: ReactNode }) {
  return (
    <fieldset id={id} className="field choices" disabled={disabled} aria-describedby={describedBy(id, hint, error)}>
      <legend className="field-label"><RequiredLabel label={label} required={required} /></legend>
      <FieldHint id={id} hint={hint} />
      {children}
      <FieldError id={id} error={error} />
    </fieldset>
  );
}

export const RadioGroup = forwardRef<HTMLInputElement, RadioGroupProps>(function RadioGroup(
  { id, name, value, onChange, onBlur, options, 'data-preview-focus': previewFocus, ...field }, ref,
) {
  const generated = useId();
  const fieldId = id ?? generated;
  const first = options.findIndex((option) => !option.disabled);
  return (
    <ChoiceFrame {...field} id={fieldId}>
      {options.map((option, index) => (
        <label key={option.value} className="choice">
          <input
            id={`${fieldId}-${index}`}
            data-preview-focus={index === first ? previewFocus : undefined}
            ref={index === first ? ref : undefined}
            type="radio"
            name={name}
            value={option.value}
            required={field.required}
            disabled={option.disabled}
            checked={value === option.value}
            data-invalid={field.error ? '' : undefined}
            aria-describedby={describedBy(fieldId, field.hint, field.error)}
            onBlur={onBlur}
            onChange={() => onChange(option.value)}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </ChoiceFrame>
  );
});

export const CheckboxGroup = forwardRef<HTMLInputElement, CheckboxGroupProps>(function CheckboxGroup(
  { id, name, value, onChange, onBlur, options, 'data-preview-focus': previewFocus, ...field }, ref,
) {
  const generated = useId();
  const fieldId = id ?? generated;
  const first = options.findIndex((option) => !option.disabled);
  return (
    <ChoiceFrame {...field} id={fieldId}>
      {options.map((option, index) => (
        <label key={option.value} className="choice">
          <input
            id={`${fieldId}-${index}`}
            data-preview-focus={index === first ? previewFocus : undefined}
            ref={index === first ? ref : undefined}
            type="checkbox"
            name={name}
            value={option.value}
            disabled={option.disabled}
            checked={value.includes(option.value)}
            aria-invalid={field.error ? true : undefined}
            aria-describedby={describedBy(fieldId, field.hint, field.error)}
            onBlur={onBlur}
            onChange={(event) => onChange(event.currentTarget.checked
              ? [...value, option.value]
              : value.filter((item) => item !== option.value))}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </ChoiceFrame>
  );
});
