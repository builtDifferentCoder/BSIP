'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Result } from '@/components/ui';
import type { StatsQuery } from '../stats';

export function RefreshStats({ updatedAt, timezone, query }: { updatedAt: string; timezone: string; query: StatsQuery }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const time = new Intl.DateTimeFormat('en-PK', { hour: '2-digit', minute: '2-digit', timeZone: timezone }).format(new Date(updatedAt));
  async function refresh() {
    setPending(true);
    setError('');
    try {
      const result = await fetch('/api/admin/stats', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
      if (!result.ok) throw new Error();
      router.refresh();
    } catch {
      setError('Could not refresh statistics. Try again.');
    } finally {
      setPending(false);
    }
  }

  return <>
    <div className="admin-controls">
      <span className="muted">Last updated <time dateTime={updatedAt}>{time}</time> ·</span>
      <button className="btn btn-outline" type="button" disabled={pending} onClick={() => void refresh()}>
        {pending ? 'Refreshing…' : 'Refresh'}
      </button>
      <a href={'/api/admin/stats/pdf?' + new URLSearchParams(query)} className="btn btn-outline" download>Download stats (PDF)</a>
    </div>
    {error && <Result tone="no">{error}</Result>}
  </>;
}

export function RegistrationControls({ query }: { query: StatsQuery }) {
  const router = useRouter();
  function update(range: StatsQuery['range'], granularity?: StatsQuery['granularity']) {
    const params = new URLSearchParams({ range });
    if (granularity) params.set('granularity', granularity);
    router.push('/admin?' + params, { scroll: false });
  }
  return <div className="registration-controls">
    <div className="admin-controls" role="group" aria-label="Registration range">
      {([['7d', '7 days'], ['30d', '30 days'], ['all', 'All']] as const).map(([range, label]) => (
        <button key={range} type="button" aria-pressed={query.range === range}
          className={'btn ' + (query.range === range ? 'btn-primary' : 'btn-outline')} onClick={() => update(range)}>
          {label}
        </button>
      ))}
    </div>
    <div className="admin-controls" role="group" aria-label="Registration granularity">
      {([['day', 'Day'], ['week', 'Week']] as const).map(([value, label]) => (
        <button key={value} type="button" aria-pressed={query.granularity === value}
          className={'btn ' + (query.granularity === value ? 'btn-primary' : 'btn-outline')} onClick={() => update(query.range, value)}>
          {label}
        </button>
      ))}
    </div>
  </div>;
}
