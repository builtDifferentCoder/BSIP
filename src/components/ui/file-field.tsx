'use client';

import { forwardRef, useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { Upload } from 'lucide-react';
import { site } from '@/config/site';
import { Button } from './button';
import { describedBy, FieldFrame, type FieldText } from './fields';

type FileFieldProps = FieldText & {
  id?: string;
  name?: string;
  value: readonly File[];
  onChange: (files: File[]) => void;
  onBlur?: () => void;
  required?: boolean;
  disabled?: boolean;
  multiple?: boolean;
  acceptedTypes?: readonly string[];
  'data-preview-focus'?: string;
};

function extensionOf(file: File) {
  return /\.[^.]+$/.exec(file.name)?.[0].toLowerCase() ?? '';
}

const imageTypes: Record<string, string | undefined> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

function FileThumbnail({ file }: { file: File }) {
  const thumbnail = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const image = thumbnail.current;
    if (!image) return;
    const preview = URL.createObjectURL(file);
    image.src = preview;
    return () => URL.revokeObjectURL(preview);
  }, [file]);

  // Local blob URLs need no remote image optimisation.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={thumbnail} className="file-thumbnail" width={44} height={44} alt="" />;
}

function fileDetails(file: File) {
  const size = file.size < 1024 * 1024
    ? `${Math.max(1, Math.round(file.size / 1024))} KB`
    : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
  const type = extensionOf(file).slice(1).toUpperCase() || file.type || 'File';
  return `${type} · ${size}`;
}

export const FileField = forwardRef<HTMLInputElement, FileFieldProps>(function FileField(
  { id, name, value, onChange, onBlur, multiple, disabled, required, acceptedTypes, label, hint, error, ...preview }, ref,
) {
  const generated = useId();
  const fieldId = id ?? generated;
  const picker = useRef<HTMLInputElement>(null);
  const replacement = useRef<number | null>(null);
  const [fileError, setFileError] = useState<string>();
  const formats = acceptedTypes
    ? site.allowedUploadTypes.filter((format) => acceptedTypes.includes(format))
    : site.allowedUploadTypes;
  const formatLabel = formats.map((format) => format.slice(1).toUpperCase()).join(', ');
  const fieldHint = hint ?? `Accepted formats: ${formatLabel || 'none'}. Up to ${site.maxUploadMb} MB per file.`;
  const shownError = fileError ?? error;

  useEffect(() => {
    const input = picker.current;
    function resetReplacement() {
      replacement.current = null;
    }
    input?.addEventListener('cancel', resetReplacement);
    return () => input?.removeEventListener('cancel', resetReplacement);
  }, []);

  function choose(index: number) {
    replacement.current = index;
    picker.current?.click();
  }

  function add(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    const index = replacement.current;
    replacement.current = null;
    if (selected.length === 0) return;
    for (const file of selected) {
      const extension = extensionOf(file);
      const expectedType = imageTypes[extension] ?? (extension === '.pdf' ? 'application/pdf' : undefined);
      if (!formats.includes(extension) || (file.type && expectedType && file.type !== expectedType)) {
        setFileError(`Choose a file in an accepted format: ${formatLabel || 'none'}.`);
        return;
      }
      if (file.size > site.maxUploadBytes) {
        setFileError(`Choose a file that is ${site.maxUploadMb} MB or smaller.`);
        return;
      }
    }
    setFileError(undefined);
    if (!multiple) onChange(selected.slice(0, 1));
    else if (index === null) onChange([...value, ...selected]);
    else onChange([...value.slice(0, index), ...selected, ...value.slice(index + 1)]);
  }

  return (
    <FieldFrame id={fieldId} label={label} hint={fieldHint} error={shownError} required={required}>
      <input
        {...preview}
        ref={(node) => {
          picker.current = node;
          if (typeof ref === 'function') return ref(node);
          if (ref) ref.current = node;
        }}
        id={fieldId}
        className="field-control file-picker"
        name={name}
        type="file"
        multiple={multiple}
        disabled={disabled}
        accept={formats.join(',')}
        required={required && value.length === 0}
        aria-invalid={shownError ? true : undefined}
        aria-describedby={describedBy(fieldId, fieldHint, shownError)}
        onChange={add}
        onBlur={onBlur}
      />
      {fileError && <span className="sr-only" role="alert">{fileError}</span>}
      {value.length > 0 && <ul className="file-list">
        {value.map((file, index) => (
          <li key={`${file.name}-${file.lastModified}-${index}`} className="file-row">
            {imageTypes[extensionOf(file)] && <FileThumbnail file={file} />}
            <div className="file-description"><strong>{file.name}</strong><span>{fileDetails(file)}</span></div>
            <div className="file-actions">
              <Button variant="quiet" disabled={disabled} aria-label={`Replace ${file.name}`} onClick={() => choose(index)}>
                <Upload size={16} strokeWidth={1.75} aria-hidden="true" /> Replace
              </Button>
              <Button variant="quiet" disabled={disabled} aria-label={`Remove ${file.name}`} onClick={() => {
                setFileError(undefined);
                onChange(value.filter((_, fileIndex) => fileIndex !== index));
                picker.current?.focus();
              }}>Remove</Button>
            </div>
          </li>
        ))}
      </ul>}
    </FieldFrame>
  );
});
