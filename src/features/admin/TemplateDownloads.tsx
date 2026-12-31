import { Card } from '@/components/ui';
import type { CandidateLayout, Filters, TemplateFile } from './reports';

const reports = [
  ['Candidate details', 'candidates', 'full'],
  ['Compact candidate list', 'candidates', 'compact'],
  ['One row per post', 'candidates', 'posts'],
  ['Category counts by test center', 'centres', undefined],
  ['Messaging contacts', 'contacts', undefined],
] as const;

export function TemplateDownloads({ filters }: { filters: Filters }) {
  function link(file: TemplateFile, format: 'xlsx' | 'csv', label: string, layout?: CandidateLayout) {
    const query = new URLSearchParams({ ...filters, file, format });
    if (layout) query.set('layout', layout);
    const text = format === 'xlsx' ? 'Excel (.xlsx)' : 'CSV';
    return <a className={format === 'xlsx' ? 'btn btn-primary' : 'btn btn-outline'} download href={'/api/admin/reports/template?' + query}
      aria-label={label + ' (' + text + ')'}>{file === 'workbook' ? 'Download all six sheets (Excel)' : text}</a>;
  }

  return <Card>
    <div className="admin-controls"><h2>Candidate downloads</h2>
      {link('workbook', 'xlsx', 'Download all six sheets')}
    </div>
    <p className="muted">Choose Excel for formatted columns, dates and wrapped posts. CSV is for importing data.</p>
    <p className="muted">All downloads use the current filters and exclude drafts. Submitted without verification
      includes pending, unverified and rejected vouchers, plus submissions without a voucher.</p>
    <div className="admin-table"><table className="acad" aria-label="Download individual reports">
      <thead><tr><th scope="col">Report</th><th scope="col">Verified</th>
        <th scope="col">Submitted without verification</th></tr></thead>
      <tbody>{reports.map(([label, kind, layout]) => <tr key={label}>
        <th scope="row">{label}</th>
        {(['verified', 'submitted'] as const).map(group => {
          const title = label + (group === 'verified' ? ' verified' : ' submitted without verification');
          return <td key={group}><div className="admin-controls">
            {link(`${group}-${kind}`, 'xlsx', title, layout)}
            {link(`${group}-${kind}`, 'csv', title, layout)}
          </div></td>;
        })}
      </tr>)}</tbody>
    </table></div>
    <p className="muted">Candidate details and one-row-per-post CSVs include full CNICs. Excel masks CNICs.
      The application fee repeats on each post row. Use candidate details to total fees.
      Messaging CSVs use UTF-8 and international mobile numbers.</p>
  </Card>;
}
