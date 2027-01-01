import { redirect } from 'next/navigation';
import { Card } from '@/components/ui';
import { candidateHeaders, categoryHeaders, reportFilters, type ReportName } from '@/features/admin/reports';
import { ReportFilters } from '@/features/admin/ReportFilters';
import { TemplateDownloads } from '@/features/admin/TemplateDownloads';
import { getAdminSession } from '@/server/admin-auth/session';
import { loadReports } from '@/server/admin/reports';

export default async function ReportsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!await getAdminSession()) redirect('/admin/login');
  const parsed = reportFilters.safeParse(await searchParams);
  if (!parsed.success) return <Card><p className="result warn">Invalid report filters. <a href="/admin/reports">Reset filters</a></p></Card>;
  const filters = parsed.data;
  const { db } = await import('@/server/db/client');
  const { categories, total, candidates, summary } = await loadReports(db, filters, 'screen');

  function download(report: ReportName, label: string) {
    return <div className="admin-controls"><h2>{label}</h2>
      <a className="btn btn-outline" download aria-label={'Download CSV for ' + label}
        href={'/api/admin/reports?' + new URLSearchParams({ report, ...filters })}>Download CSV</a>
    </div>;
  }

  return <ReportFilters filters={filters}>
    <Card>
      <div className="admin-controls">
        <h2>Eligibility review</h2>
        <a className="btn btn-primary" download href="/api/admin/reports/eligibility">Download all submitted candidates (CSV)</a>
      </div>
      <p className="muted">One row per submitted candidate across all payment statuses. This download ignores the filters above.
        It includes full CNICs, date of birth, age, domicile, quota, qualifications and experience. Keep the file private.</p>
    </Card>
    <TemplateDownloads filters={filters} />
    <Card>
      {download('centres', summary.title)}
      <p className="muted">Verified payments are in brackets. Each submitted candidate counts once per city and once
        in each selected category. ATC posts count under ATS.</p>
      <div className="admin-table"><table className="acad" aria-label={summary.title}>
        <thead><tr>{summary.headers.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{summary.rows.map(([city, centre, ...cells], rowIndex) => <tr key={rowIndex}>
          <th scope="row">{city}</th><td>{centre}</td>
          {cells.map((value, index) => <td key={summary.headers[index + 2]}>{centre ? value : <strong>{value}</strong>}</td>)}
        </tr>)}</tbody>
      </table></div>
    </Card>
    <Card>
      <details>
      <summary>View payment details by category and test centre</summary>
      {download('categories', 'Licence category by test centre')}
      <p className="muted">Each application counts once per fee category and once in the total. ATC posts fall under ATS.
        Only verified fees are collected (Rs).</p>
      <div className="admin-table"><table className="acad" aria-label="Licence category by test centre">
        <thead><tr>{categoryHeaders.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{[...categories, total].map(row => <tr key={JSON.stringify([row.category, row.centre])}>
          <th scope="row">{row.category}</th><td>{row.centre}</td><td>{row.submitted}</td>
          <td>{row.paid}</td><td>{row.rejected}</td><td>{row.collected.toLocaleString('en-PK')}</td>
        </tr>)}</tbody>
      </table></div>
      </details>
    </Card>
    <Card>
      {download('multiple-posts', 'Candidates with multiple posts')}
      <p className="muted">Matching candidates are shown with all their posts and fees within the selected post type.
        At least two distinct posts are required. The CSV contains full CNICs.</p>
      {candidates.length ? <div className="admin-table"><table className="acad" aria-label="Candidates with multiple posts">
        <thead><tr>{candidateHeaders.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{candidates.map((row, index) => <tr key={index}>
          <td>{row.cnic}</td><th scope="row">{row.name}</th><td>{row.mobile}</td><td>{row.posts}</td>
          <td>{row.postCount}</td><td>{row.centre}</td><td>{row.submission}</td><td>{row.voucher}</td>
          <td>{row.fee.toLocaleString('en-PK')}</td>
        </tr>)}</tbody>
      </table></div> : <p>No matching candidates.</p>}
    </Card>
  </ReportFilters>;
}
