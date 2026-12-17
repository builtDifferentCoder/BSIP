import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui';
import { ChartCard, CountBars, RegistrationLine } from '@/features/admin/charts/Charts';
import { RefreshStats, RegistrationControls } from '@/features/admin/charts/DashboardControls';
import { postCountLabel, postReceiptLegend, postStatsGroups, postStreamCounts, statsQueryParams, statsTiles } from '@/features/admin/stats';
import { statusColors } from '@/features/admin/status-colors';
import { getAdminSession } from '@/server/admin-auth/session';
import { getStats } from '@/server/admin/stats-cache';

function applicantsLink(filter: string, value: string) {
  return '/admin/applicants?' + new URLSearchParams({ [filter]: value });
}

function ExactValues({ headers, rows, label }: { headers: string[]; rows: ReactNode[][]; label: string }) {
  return <div className="admin-table"><table className="acad" aria-label={label}>
    <thead><tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
    <tbody>{rows.map(([first, ...cells], index) => <tr key={index}>
      <th scope="row">{first}</th>
      {cells.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}
    </tr>)}</tbody>
  </table></div>;
}

export default async function AdminPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!await getAdminSession()) redirect('/admin/login');
  const query = statsQueryParams.catch({ range: '30d', granularity: 'day' }).parse(await searchParams);
  const data = await getStats(query);
  const statusData = data.statuses.map((row) => ({ ...row, color: statusColors[row.key].color, href: applicantsLink('status', row.key) }));
  const centreData = data.centres.map((row) => ({ ...row, href: applicantsLink('centre', row.id) }));
  const postGroups = postStatsGroups(data.posts.map((row) => ({ ...row, countLabel: postCountLabel(row), href: applicantsLink('post', row.key) })));
  const regionData = data.provinces.map((row) => ({ ...row, href: applicantsLink('province', row.label) }));
  const hasSubmissions = data.totals.submitted > 0;
  const hasRegistrations = data.totals.registered > 0;

  return <>
    <RefreshStats updatedAt={data.generatedAt} timezone={data.timezone} query={query} />
    <div className="admin-metrics">
      {statsTiles(data.totals).map(([label, count]) => <Card key={label}>
        <dl><dt>{label}</dt><dd>{count.toLocaleString('en-PK')}</dd></dl>
      </Card>)}
    </div>
    <div className="admin-chart-grid">
      <ChartCard title="Applicants by voucher status" empty={!hasRegistrations}
        chart={<CountBars data={statusData} title="Applicants by voucher status" />}>
        <ExactValues label="Voucher status counts" headers={['Status', 'Applicants', '%']} rows={statusData.map((row) => [
          <Link key={row.key} href={row.href}>{row.label}</Link>,
          row.count, (hasRegistrations ? 100 * row.count / data.totals.registered : 0).toFixed(1) + '%',
        ])} />
      </ChartCard>
      <ChartCard title="Applicants by test centre" empty={!centreData.some(({ count }) => count > 0)} stacked
        chart={<CountBars data={centreData.filter(({ count }) => count > 0).slice(0, 15)} title="Applicants by test centre" />}>
        <h3>By province</h3>
        <ExactValues label="Test centre counts by province" headers={['Province', 'Applicants']}
          rows={data.centreProvinces.map(({ label, count }) => [label, count])} />
        <ExactValues label="Test centre counts" headers={['Test centre', 'Applicants']} rows={centreData.map((row) => [
          <Link key={row.id} href={row.href}>{row.label}</Link>, row.count,
        ])} />
      </ChartCard>
      {postGroups.map(({ label, title, rows, count, receipts, seats }) => <ChartCard key={label} title={title} note={postReceiptLegend} empty={false} stacked
        chart={<CountBars data={rows} title={title} />}>
        <ExactValues label={title} headers={['Post', 'BPS', 'Seats', 'Applications', 'Receipt uploaded']} rows={[
          ...rows.map((row) => [
            <div key={row.key}><Link href={row.href}>{row.label}</Link>
              {row.streams && <div className="muted">{postStreamCounts(row.streams)}</div>}</div>,
            row.bps, row.seats, row.count, row.receipts,
          ]),
          ['Total', '—', seats, count, receipts],
        ]} />
        <p className="muted">Each application counts once for every selected post, so the total can exceed the number of applicants.</p>
      </ChartCard>)}
      <ChartCard title="Applicants by region" empty={!hasSubmissions}
        chart={<CountBars data={regionData} title="Applicants by region" />}>
        <ExactValues label="Province counts" headers={['Province', 'Applicants']} rows={regionData.map((row) => [
          <Link key={row.label} href={row.href}>{row.label}</Link>, row.count,
        ])} />
        <h3>Top 10 districts</h3>
        {data.districts.length ? <ExactValues label="Top 10 districts" headers={['District', 'Province', 'Applicants']}
          rows={data.districts.map((row) => [row.district, row.province, row.count])} /> : <p className="muted">No data yet</p>}
      </ChartCard>
      <ChartCard title="Registrations over time" empty={!hasRegistrations} stacked chart={<>
        <RegistrationControls query={query} />
        <RegistrationLine data={data.registrations} />
      </>}>
        {!hasRegistrations && <RegistrationControls query={query} />}
        <ExactValues label="Recent registrations" headers={[query.granularity === 'week' ? 'Week beginning' : 'Date', 'Registrations']}
          rows={data.registrations.slice(-7).map((row) => [row.label, row.count])} />
      </ChartCard>
    </div>
  </>;
}
