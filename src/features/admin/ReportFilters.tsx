'use client';

import { useRouter } from 'next/navigation';
import { useOptimistic, useTransition, type ReactNode } from 'react';
import { Card } from '@/components/ui';
import { reportFilters, type Filters } from './reports';

const choices = [
  ['multiple', 'Multiple posts only'], ['submitted', 'Submitted only'], ['paid', 'Fee paid (verified) only'],
  ['unpaid', 'Fee not paid (not verified)'], ['rejected', 'Rejected only'],
  ['technical', 'Technical'], ['nontechnical', 'Non-technical'],
] as const satisfies readonly [keyof Filters, string][];

export function ReportFilters({ filters, children }: { filters: Filters; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useOptimistic(filters);

  function update(next: Filters) {
    const query = new URLSearchParams(next).toString();
    startTransition(() => {
      setSelected(next);
      router.replace('/admin/reports' + (query ? '?' + query : ''), { scroll: false });
    });
  }

  return <>
    <Card>
      <h2>Report filters</h2>
      <form className="report-filters">
        <div className="admin-controls">{choices.map(([key, label]) =>
          <label key={key}><input type="checkbox" name={key} value="1" checked={Boolean(selected[key])}
            onChange={event => {
              const next = { ...selected };
              if (event.target.checked) next[key] = '1';
              else delete next[key];
              update(reportFilters.parse(next));
            }} /> {label}</label>)}
        </div>
        <p className="muted">All checked filters must match. Post type filters apply before counting posts and fees.
          Fee not paid includes rejected receipts and drafts without a voucher.</p>
        <div className="admin-controls">
          <button className="btn btn-outline" type="button" onClick={() => update({})}>Reset filters</button>
          <span role="status">{pending ? 'Updating reports…' : ''}</span>
        </div>
      </form>
    </Card>
    <div aria-busy={pending} inert={pending}>{children}</div>
  </>;
}
