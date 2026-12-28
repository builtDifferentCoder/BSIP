'use client';

import { useRouter } from 'next/navigation';
import { useOptimistic, useTransition, type ReactNode } from 'react';
import { Card } from '@/components/ui';
import { postFor, postKeys } from '@/features/application/data/posts';
import { feeCategories } from '@/features/application/logic/fees';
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

  function option(group: 'category' | 'post', value: string, label: string) {
    const values = selected[group]?.split(',') ?? [];
    return <label key={value}>
      <input type="checkbox" name={group} value={value} checked={values.includes(value)}
        onChange={event => {
          const items = event.target.checked ? [...values, value] : values.filter(item => item !== value);
          const next = { ...selected };
          if (items.length) next[group] = items.join(',');
          else delete next[group];
          update(reportFilters.parse(next));
        }} /> {label}
    </label>;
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
        <h3>Category</h3>
        <div className="admin-controls">{feeCategories.map(category =>
          option('category', category, category === 'ATS' ? 'ATS (ATC)' : category))}</div>
        <details>
          <summary>Specific posts{selected.post ? ' (' + selected.post.split(',').length + ' selected)' : ''}</summary>
          <div className="admin-controls">{postKeys.map(key => option('post', key, postFor(key).label))}</div>
        </details>
        <p className="muted">Choose any categories or posts. A post must match both groups when both are selected.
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
