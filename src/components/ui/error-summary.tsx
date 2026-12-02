'use client';

import { useEffect, useId, useRef } from 'react';
import { CircleAlert } from 'lucide-react';

export type SummaryIssue = { fieldId: string; message: string };

export function ErrorSummary({
  issues, heading = 'Check your answers', focus = true, focusKey,
}: {
  issues: readonly SummaryIssue[];
  heading?: string;
  focus?: boolean;
  focusKey?: number;
}) {
  const titleId = useId();
  const summary = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focus && issues.length > 0) summary.current?.focus();
  }, [focus, focusKey, issues.length]);

  if (issues.length === 0) return null;

  return (
    <div className="error-summary" ref={summary} tabIndex={-1} role="region" aria-labelledby={titleId}>
      <h2 id={titleId}><CircleAlert size={18} strokeWidth={1.75} aria-hidden="true" /> {heading}</h2>
      <ul>
        {issues.map(({ fieldId, message }, index) => (
          <li key={`${fieldId}-${index}`}>
            <a href={`#${encodeURIComponent(fieldId)}`} onClick={(event) => {
              const field = document.getElementById(fieldId);
              if (!field) return;
              const control = field.matches('fieldset')
                ? field.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')
                : field;
              if (control) {
                event.preventDefault();
                control.focus();
              }
            }}>{message}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}
