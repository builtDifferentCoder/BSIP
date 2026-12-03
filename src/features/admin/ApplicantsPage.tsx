'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Card } from '@/components/ui';
import { formatMoney } from '@/config/site';
import { postFor, postKeys } from '@/features/application/data/posts';
import { districts } from '@/features/application/data/districts';
import { testCenters } from '@/features/application/test-centers';
import type { ApplicantList } from '@/server/admin/applicants';
import type { ApplicantQuery } from './applicants';
import { ApplicantModal } from './ApplicantModal';
import { ApprovalSuccess, ApprovePayment } from './ApprovePayment';
import { adminDate } from './format';
import { applicantStatuses, statusColors } from './status-colors';
import { StatusBadge } from './StatusBadge';
import { VoucherVerificationPanel } from './VoucherVerificationPanel';

type Row = ApplicantList['rows'][number];
type Filters = Record<string, string | null>;
const statuses = ['all', ...applicantStatuses] as const;

function SearchBox({ initial, onSearch }: { initial: string; onSearch: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    if (value === initial) return;
    const timer = window.setTimeout(() => onSearch(value.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [value, initial, onSearch]);
  return <div><label htmlFor="applicant-search">Search</label>
    <input id="applicant-search" type="search" maxLength={200} value={value} onChange={(event) => setValue(event.target.value)} />
  </div>;
}

function ApplicantTile({ row, open, onUpdate }: { row: Row; open: () => void; onUpdate: () => void }) {
  const verification = row.verification;
  const [confirm, setConfirm] = useState(false);
  const [approved, setApproved] = useState(false);
  const canApprove = verification && row.voucherStatus === 'unverified' && !approved;

  useEffect(() => {
    if (!approved) return;
    const timer = window.setTimeout(onUpdate, 2_000);
    return () => window.clearTimeout(timer);
  }, [approved, onUpdate]);

  return <Card tabIndex={0} className="verification-tile" onKeyDown={(event) => {
    if (event.target === event.currentTarget && event.key.toLowerCase() === 'a' && !event.altKey && !event.ctrlKey &&
        !event.metaKey && canApprove) {
      event.preventDefault();
      setConfirm(true);
    }
  }}>
    <div className="admin-dialog-header"><h2>{row.fullName}</h2><StatusBadge status={approved ? 'verified' : row.voucherStatus} /></div>
    {verification ? <VoucherVerificationPanel verification={verification} /> : <p>No voucher issued.</p>}
    {approved && <ApprovalSuccess tile />}
    <div className="admin-controls">
      {canApprove && <button className="btn btn-approve" type="button" onClick={() => setConfirm(true)}>Approve payment</button>}
      <button className="btn btn-outline" type="button" onClick={open}>Open full application</button>
    </div>
    {confirm && verification && <ApprovePayment name={row.fullName} payment={verification} close={() => setConfirm(false)}
      onApproved={() => setApproved(true)} onConflict={onUpdate} />}
  </Card>;
}

function ApplicantsTable({ data, onOpen }: { data: ApplicantList; onOpen: (id: string) => void }) {
  const columns = ['#', 'Name', 'CNIC', 'Posts', 'Test centre', 'Province', 'Voucher no.', 'Amount', 'Status', 'Submitted'];
  return <div className="admin-table"><table className="acad">
    <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{data.rows.map((row, index) => <tr key={row.userId} tabIndex={0}
      onClick={(event) => { event.currentTarget.focus(); onOpen(row.userId); }}
      onKeyDown={(event) => { if (event.target === event.currentTarget && event.key === 'Enter') onOpen(row.userId); }}>
      <td>{(data.page - 1) * data.pageSize + index + 1}</td>
      <td><button type="button" className="applicant-name" onClick={(event) => { event.stopPropagation(); onOpen(row.userId); }}>{row.fullName}</button></td>
      <td>{row.cnic ?? '—'}</td><td>{row.posts.map((post) => post.label).join(', ') || '—'}</td>
      <td>{row.testCentre ?? '—'}</td><td>{row.province ?? '—'}</td><td>{row.voucherNo ?? '—'}</td>
      <td>{row.amount == null ? '—' : formatMoney(row.amount)}</td><td><StatusBadge status={row.voucherStatus} /></td>
      <td>{adminDate(row.submittedAt)}</td>
    </tr>)}</tbody>
  </table></div>;
}

export function ApplicantsPage({ data, query, id, invalidFilter }: {
  data: ApplicantList; query: ApplicantQuery; id: string | null; invalidFilter: boolean;
}) {
  const router = useRouter();
  const params = useSearchParams();
  function navigate(changes: Filters, replace = false) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const path = '/admin/applicants' + (next.size ? '?' + next.toString() : '');
    if (replace) router.replace(path, { scroll: false });
    else router.push(path, { scroll: false });
  }
  const choose = (key: string, value: string) => navigate({ [key]: value, page: null, id: null });
  const open = (userId: string) => navigate({ id: userId });
  const refresh = () => router.refresh();
  return <>
    <Card>
      <h2>Applicants</h2>
      {invalidFilter && <p className="result warn">Some applicant filters were invalid. Showing the default list.</p>}
      <div className="admin-controls applicant-tabs" aria-label="Applicant status" role="group">
        {statuses.map((status) => <button type="button" key={status}
          className={'btn ' + (query.status === status ? 'btn-navy' : 'btn-outline')}
          aria-pressed={query.status === status}
          onClick={() => navigate({ status: status === 'all' ? null : status, page: null, view: null, sort: null, id: null })}>
          {status === 'all' ? 'All' : statusColors[status].label} ({data.counts[status]})
        </button>)}
      </div>
      <div className="admin-controls applicant-views" aria-label="Applicant view" role="group">
        {(['tiles', 'table'] as const).map((view) => <button key={view} type="button"
          aria-pressed={query.view === view} className={'btn ' + (query.view === view ? 'btn-navy' : 'btn-outline')}
          onClick={() => choose('view', view)}>{view === 'tiles' ? 'Tiles' : 'Table'}</button>)}
      </div>
      <div className="applicant-filters">
        <SearchBox key={query.q ?? ''} initial={query.q ?? ''} onSearch={(q) => navigate({ q, page: null, id: null }, true)} />
        <div><label htmlFor="applicant-post">Post</label>
          <select id="applicant-post" value={query.post ?? ''} onChange={(event) => choose('post', event.target.value)}>
            <option value="">All posts</option>
            {postKeys.map((key) => <option key={key} value={key}>{postFor(key).label}</option>)}
          </select>
        </div>
        <div><label htmlFor="applicant-centre">Test centre</label>
          <select id="applicant-centre" value={query.centre ?? ''} onChange={(event) => choose('centre', event.target.value)}>
            <option value="">All centres</option>
            {[...new Set([...testCenters, ...(query.centre ? [query.centre] : [])])].map((centre) =>
              <option key={centre}>{centre}</option>)}
          </select>
        </div>
        <div><label htmlFor="applicant-province">Province</label>
          <select id="applicant-province" value={query.province ?? ''} onChange={(event) => choose('province', event.target.value)}>
            <option value="">All provinces</option>
            {Object.keys(districts).map((province) => <option key={province}>{province}</option>)}
          </select>
        </div>
      </div>
      {query.view === 'table' && <ApplicantsTable data={data} onOpen={open} />}
      {!data.rows.length && <p>No applicants found.</p>}
    </Card>
    {query.view === 'tiles' && data.rows.map((row) => <ApplicantTile key={row.userId} row={row} open={() => open(row.userId)} onUpdate={refresh} />)}
    <div className="admin-controls" aria-label="Applicant pagination" role="group">
      <button type="button" className="btn btn-outline" disabled={query.page <= 1}
        onClick={() => navigate({ page: String(query.page - 1) })}>Previous</button>
      <span>Page {data.page} of {data.pages} · {data.total} applicants</span>
      <button type="button" className="btn btn-outline" disabled={query.page >= data.pages}
        onClick={() => navigate({ page: String(query.page + 1) })}>Next</button>
    </div>
    {id && <ApplicantModal key={id} id={id} onClose={() => navigate({ id: null }, true)} onUpdate={refresh} />}
  </>;
}
