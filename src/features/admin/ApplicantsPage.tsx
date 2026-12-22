'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Card, Result } from '@/components/ui';
import { formatMoney } from '@/config/site';
import { postFor, postKeys } from '@/features/application/data/posts';
import { districts } from '@/features/application/data/districts';
import { testCenters, testCentreLabel } from '@/features/application/test-centers';
import type { ApplicantList } from '@/server/admin/applicants';
import type { ApplicantQuery } from './applicants';
import { hasPaymentRecord } from './delete-applicant';
import { DeleteApplicantDialog, type ApplicantToDelete } from './DeleteApplicantDialog';
import { ApplicantModal } from './ApplicantModal';
import { ApprovalSuccess, ApprovePayment, type PaymentDecision } from './ApprovePayment';
import { adminDate } from './format';
import { applicantStatuses, statusColors } from './status-colors';
import { StatusBadge } from './StatusBadge';
import { ApplicantReceiptDialog, VoucherVerificationPanel } from './VoucherVerificationPanel';

type Row = ApplicantList['rows'][number];
type RowAction = 'receipt' | PaymentDecision;
type Filters = Record<string, string | null>;
const statuses = ['all', ...applicantStatuses] as const;

function SearchBox({ initial, onSearch }: { initial: string; onSearch: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  // Follow URL changes (tabs, back/forward) without disturbing someone who is still typing.
  useEffect(() => {
    if (document.activeElement !== input.current) setValue(initial);
  }, [initial]);
  useEffect(() => {
    if (value.trim() === initial) return;
    const timer = window.setTimeout(() => onSearch(value.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [value, initial, onSearch]);
  return <div><label htmlFor="applicant-search">Search</label>
    <input ref={input} id="applicant-search" type="search" maxLength={200} value={value} onChange={(event) => setValue(event.target.value)} />
  </div>;
}

function ApplicantTile({ row, open, onUpdate }: { row: Row; open: () => void; onUpdate: () => void }) {
  const verification = row.verification;
  const [decision, setDecision] = useState<PaymentDecision>();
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
      setDecision('approve');
    }
  }}>
    <div className="admin-dialog-header"><h2>{row.fullName}</h2><StatusBadge status={approved ? 'verified' : row.voucherStatus} /></div>
    {verification ? <VoucherVerificationPanel verification={verification} /> : <p>No voucher issued.</p>}
    {approved && <ApprovalSuccess tile />}
    <div className="admin-controls">
      {canApprove && <button className="btn btn-approve" type="button" onClick={() => setDecision('approve')}>Approve payment</button>}
      {canApprove && <button className="btn btn-reject" type="button" onClick={() => setDecision('reject')}>Reject</button>}
      {verification && row.voucherStatus === 'rejected' && !approved &&
        <button className="btn btn-approve" type="button" onClick={() => setDecision('verify-rejected')}>Mark as verified</button>}
      <button className="btn btn-outline" type="button" onClick={open}>Open full application</button>
    </div>
    {decision && verification && <ApprovePayment name={row.fullName} payment={verification} decision={decision} close={() => setDecision(undefined)}
      onApproved={() => decision === 'approve' ? setApproved(true) : onUpdate()} onConflict={onUpdate} />}
  </Card>;
}

function ApplicantsTable({ data, status, isSuper, onOpen, onAction, onDelete }: {
  data: ApplicantList; status: ApplicantQuery['status']; isSuper: boolean;
  onOpen: (id: string) => void; onAction: (row: Row, action: RowAction) => void; onDelete: (applicant: ApplicantToDelete) => void;
}) {
  const columns = ['#', 'Name', 'CNIC', 'Posts', 'Test centre', 'Province', 'Voucher no.', 'Amount', 'Status', 'Submitted'];
  if (status === 'rejected') columns.push('Reason for rejection');
  columns.push('Actions');
  return <div className="admin-table"><table className="acad">
    <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{data.rows.map((row, index) => <tr key={row.userId} tabIndex={0}
      onClick={(event) => { event.currentTarget.focus(); onOpen(row.userId); }}
      onKeyDown={(event) => { if (event.target === event.currentTarget && event.key === 'Enter') onOpen(row.userId); }}>
      <td>{(data.page - 1) * data.pageSize + index + 1}</td>
      <td><button type="button" className="applicant-name" onClick={(event) => { event.stopPropagation(); onOpen(row.userId); }}>{row.fullName}</button></td>
      <td>{row.cnic ?? '—'}</td><td>{row.posts.map((post) => post.label).join(', ') || '—'}</td>
      <td>{row.testCentre ? testCentreLabel(row.testCentre) : '—'}</td><td>{row.province ?? '—'}</td><td>{row.voucherNo ?? '—'}</td>
      <td>{row.amount == null ? '—' : formatMoney(row.amount)}</td><td><StatusBadge status={row.voucherStatus} /></td>
      <td>{adminDate(row.submittedAt)}</td>
      {status === 'rejected' && <td>
        {row.rejectionReason && <details onClick={(event) => event.stopPropagation()}>
          <summary title={row.rejectionReason}>{row.rejectionReason.length > 55 ? row.rejectionReason.slice(0, 55) + '…' : row.rejectionReason}</summary>
          <p>{row.rejectionReason}</p>
        </details>}
      </td>}
      <td>{status === 'unverified' && row.voucherId && row.voucherStatus === 'unverified' && <div className="admin-controls receipt-row-actions">
        <button type="button" className="btn btn-outline" onClick={(event) => { event.stopPropagation(); onAction(row, 'receipt'); }}>View receipt</button>
        <button type="button" className="btn btn-approve" onClick={(event) => { event.stopPropagation(); onAction(row, 'approve'); }}>Approve</button>
        <button type="button" className="btn btn-reject" onClick={(event) => { event.stopPropagation(); onAction(row, 'reject'); }}>Reject</button>
      </div>}
        {status === 'rejected' && row.voucherId && row.voucherStatus === 'rejected' && <button type="button" className="btn btn-approve"
          onClick={(event) => { event.stopPropagation(); onAction(row, 'verify-rejected'); }}>Mark as verified</button>}
        {status === 'all' && (isSuper || !hasPaymentRecord(row.voucherStatus)) && <button type="button" className="req border-0 bg-transparent underline"
          aria-label={'Delete ' + row.fullName} onClick={(event) => {
            event.stopPropagation();
            onDelete({ id: row.userId, name: row.fullName, cnic: row.cnic, status: row.voucherStatus,
              voucherNo: row.voucherNo, amount: row.amount });
          }}><span aria-hidden="true">🗑 </span>Delete</button>}
      </td>
    </tr>)}</tbody>
  </table></div>;
}

export function ApplicantsPage({ data, query, id, invalidFilter, isSuper }: {
  data: ApplicantList; query: ApplicantQuery; id: string | null; invalidFilter: boolean; isSuper: boolean;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [rowAction, setRowAction] = useState<{ row: Row; action: RowAction }>();
  const [result, setResult] = useState('');
  const [deleting, setDeleting] = useState<ApplicantToDelete>();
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
      <div className="admin-controls">
        <a href="/api/admin/exports/unpaid-applicants.xlsx" className="btn btn-outline" download>Export unpaid applicants (Excel)</a>
      </div>
      {invalidFilter && <p className="result warn">Some applicant filters were invalid. Showing the default list.</p>}
      <div className="admin-controls applicant-tabs" aria-label="Applicant status" role="group">
        {statuses.map((status) => <button type="button" key={status}
          className={'btn ' + (query.status === status ? 'btn-primary' : 'btn-outline')}
          aria-pressed={query.status === status}
          onClick={() => { setResult(''); navigate({ status: status === 'all' ? null : status, page: null, view: null, sort: null, id: null }); }}>
          {status === 'all' ? 'All' : statusColors[status].label} ({data.counts[status]})
        </button>)}
      </div>
      {query.status !== 'unverified' && <div className="admin-controls applicant-views" aria-label="Applicant view" role="group">
        {(['tiles', 'table'] as const).map((view) => <button key={view} type="button"
          aria-pressed={query.view === view} className={'btn ' + (query.view === view ? 'btn-primary' : 'btn-outline')}
          onClick={() => choose('view', view)}>{view === 'tiles' ? 'Tiles' : 'Table'}</button>)}
      </div>}
      <div className="applicant-filters">
        <SearchBox initial={query.q ?? ''} onSearch={(q) => navigate({ q, page: null, id: null }, true)} />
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
              <option key={centre}>{testCentreLabel(centre)}</option>)}
          </select>
        </div>
        <div><label htmlFor="applicant-province">Province</label>
          <select id="applicant-province" value={query.province ?? ''} onChange={(event) => choose('province', event.target.value)}>
            <option value="">All provinces</option>
            {Object.keys(districts).map((province) => <option key={province}>{province}</option>)}
          </select>
        </div>
      </div>
      {result && <Result tone="ok">{result}</Result>}
      {query.view === 'table' && <ApplicantsTable data={data} status={query.status} isSuper={isSuper} onOpen={open} onDelete={setDeleting}
        onAction={(row, action) => { setResult(''); setRowAction({ row, action }); }} />}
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
    {rowAction?.row.voucherId && (rowAction.action === 'receipt'
      ? <ApplicantReceiptDialog voucherId={rowAction.row.voucherId} close={() => setRowAction(undefined)} />
      : <ApprovePayment name={rowAction.row.fullName} decision={rowAction.action}
          payment={{ id: rowAction.row.voucherId, view: {
            voucherNo: rowAction.row.voucherNo ?? '', total: rowAction.row.amount === null ? '—' : formatMoney(rowAction.row.amount),
          } }} close={() => setRowAction(undefined)} onConflict={refresh} onApproved={() => {
            setResult(rowAction.action === 'reject' ? 'Receipt rejected.' : 'Payment verified.');
            refresh();
          }} />)}
    {id && <ApplicantModal key={id} id={id} isSuper={isSuper} onDelete={query.status === 'all' ? setDeleting : undefined}
      onClose={() => navigate({ id: null }, true)} onUpdate={refresh} />}
    {deleting && <DeleteApplicantDialog applicant={deleting} close={() => setDeleting(undefined)} onDeleted={(filesPending) => {
      setDeleting(undefined);
      setResult('Applicant deleted.' + (filesPending ? ' ' + filesPending + ' files are queued for removal.' : ''));
      if (id === deleting.id) navigate({ id: null }, true);
      else refresh();
    }} />}
  </>;
}
