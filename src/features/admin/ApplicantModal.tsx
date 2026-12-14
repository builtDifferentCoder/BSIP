'use client';

import { hasPaymentRecord } from './delete-applicant';
import type { ApplicantToDelete } from './DeleteApplicantDialog';
import { Fragment, useCallback, useEffect, useId, useState } from 'react';
import { Card, Result } from '@/components/ui';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { formatMoney } from '@/config/site';
import { TechnicalQualificationDetails } from '@/features/application/cards/post-specific/technical-qualification-details';
import { licenceLabels, qualificationInstituteLabel, technicalQualificationLabels, militarySpecialities } from '@/features/application/data/technical-qualifications';
import { recoverApplicationDraft } from '@/features/application/schema/draft-recovery';
import { readTechnicalQualification } from '@/features/application/schema/licence-drafts';
import { valueAtPath } from '@/features/application/locked-fields';
import { postLabel } from '@/features/application/data/post-streams';
import { posts, type PostKey } from '@/features/application/data/posts';
import { isRetiredApplicationFilePath } from '@/features/application/schema/file-fields';
import { testCentreLabel } from '@/features/application/test-centers';
import type { ApplicantDetail } from '@/server/admin/applicants';
import { ApprovalSuccess, ApprovePayment, type PaymentDecision } from './ApprovePayment';
import { adminDate } from './format';
import { StatusBadge } from './StatusBadge';
import { VoucherVerificationPanel } from './VoucherVerificationPanel';

const personalFields = [
  ['fullName', 'Full name'], ['fatherName', 'Father / husband name'], ['dateOfBirth', 'Date of birth'],
  ['cnic', 'CNIC number'], ['passportNumber', 'Passport number'], ['gender', 'Gender'], ['religion', 'Religion'], ['disability', 'Disability'], ['domicile', 'Domicile'], ['quota', 'Quota'],
  ['mobile', 'Mobile number'], ['email', 'Email'], ['address.permanentAddress', 'Permanent address'], ['address.temporaryAddress', 'Temporary / current address'],
  ['address.tehsil', 'Tehsil / suburb'], ['address.city', 'City'], ['address.cityOther', 'Other city'], ['address.province', 'Province'],
  ['address.district', 'District'], ['address.districtOther', 'Other district'], ['address.sameAsPermanent', 'Same as permanent address'],
] as const;

const sectionLabels = {
  relevantQualification: 'Qualification relevant to the selected posts',
  relevantQualificationOther: 'Other qualification',
  academics: 'Academic qualifications',
  technical: 'Technical qualification',
  techExperience: 'Technical experience',
  atc: 'ATC qualification',
  courses: 'Investigation courses',
  additionalInformation: 'Additional information',
  office: 'MS Office',
  experience: 'Experience details',
  driving: 'Driving licence',
} as const;

const fileLabels: Record<string, string> = {
  'personal.photo': 'Passport-size photograph',
  'personal.cnicFront': 'CNIC — front',
  'personal.cnicBack': 'CNIC — back',
  'personal.domicileScan': 'Domicile scan',
  'academics.certificate': 'Educational degree / certificate',
  'technical.certificate': 'Technical qualification certificate',
  'technical.licences.certificate': 'Technical qualification certificate',
  'technical.pcaa.photo': 'Licence photograph',
  'technical.pcaa.validUptoPhoto': 'Valid-upto photograph',
  'driving.front': 'Driving licence — front side',
  'driving.back': 'Driving licence — back side',
  'documents.degrees': 'Academic degrees / result cards',
  'documents.bundle': 'All documents (single PDF)',
  'documents.experience': 'Experience certificate',
};

function labelFor(path: string) {
  const parts = path.split('.').filter((part) => !/^\d+$/.test(part));
  const known = fileLabels[parts.join('.')] ?? licenceLabels[path as keyof typeof licenceLabels];
  if (known) return known;
  return (parts.at(-1) ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (letter) => letter.toUpperCase());
}

function DisplayValue({ value, legacy }: { value: unknown; legacy?: boolean }) {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    if (!value.length) return '—';
    return <ol>{value.map((entry, index) => <li key={index}><DisplayValue value={entry} legacy={legacy} /></li>)}</ol>;
  }
  if (typeof value === 'object') {
    if ('originalFilename' in value && typeof value.originalFilename === 'string') return value.originalFilename;
    const entries = Object.entries(value);
    if (!entries.length) return '—';
    return <dl className="admin-detail-values">{entries.map(([key, child]) => <div key={key}>
      <dt>{key === 'institute' && 'code' in value ? qualificationInstituteLabel : labelFor(key)}</dt><dd>{legacy && 'category' in value && ['supervisor', 'from', 'to'].includes(key) &&
        (child == null || child === '') ? '— (not collected)' : <DisplayValue value={key === 'code' && typeof child === 'string' && Object.hasOwn(technicalQualificationLabels, child)
          ? technicalQualificationLabels[child as keyof typeof technicalQualificationLabels] :
          key === 'militarySpeciality' ? militarySpecialities.find(({ value }) => value === child)?.label ?? child : child} legacy={legacy} />}</dd>
    </div>)}</dl>;
  }
  return '—';
}

function ApplicantSections({ detail }: { detail: ApplicantDetail }) {
  const stored = detail.application?.data;
  const draft = stored && detail.application?.status === 'draft';
  const data = draft ? recoverApplicationDraft(stored) : stored;
  const documents = draft ? detail.documents.filter(({ path }) => !isRetiredApplicationFilePath(path)) : detail.documents;
  const technical = readTechnicalQualification(data?.technical);
  const olderDocuments = detail.application?.status === 'submitted' ?
    documents.filter(({ path }) => isRetiredApplicationFilePath(path)) : [];
  const currentDocuments = documents.filter(({ path }) => !isRetiredApplicationFilePath(path));
  const selected = Array.isArray(data?.posts) ? data.posts.filter((key): key is PostKey =>
    typeof key === 'string' && Object.hasOwn(posts, key)) : [];
  return <>
    <Card>
      <h2>Candidate account</h2>
      <dl className="admin-detail-values">
        <div><dt>Name</dt><dd>{detail.account.fullName}</dd></div>
        <div><dt>Account email</dt><dd>{detail.account.email}</dd></div>
        <div><dt>Registered</dt><dd>{adminDate(detail.account.registeredAt)}</dd></div>
        {detail.application && <>
          <div><dt>Application ID</dt><dd>{detail.application.id}</dd></div>
          <div><dt>Submitted</dt><dd>{adminDate(detail.application.submittedAt)}</dd></div>
          <div><dt>Last saved</dt><dd>{adminDate(detail.application.lastSavedAt)}</dd></div>
          <div><dt>Declaration accepted</dt><dd><DisplayValue value={data?.declarationAccepted} /></dd></div>
        </>}
      </dl>
    </Card>
    {!data ? <p>No application started.</p> : <>
      <Card>
        <h2>1. Personal Information</h2>
        <dl className="admin-detail-values">{personalFields.map(([path, label]) => <div key={path}>
          <dt>{label}</dt><dd><DisplayValue value={valueAtPath(data, 'personal.' + path)} /></dd>
        </div>)}</dl>
      </Card>
      <Card>
        <h2>2. Posts Applied For</h2>
        <dl className="admin-detail-values">
          <div><dt>Posts applied for</dt><dd>{selected.map((key) => postLabel(key, data?.postLicenceStreams)).join(', ') || '—'}</dd></div>
          <div><dt>Preferred test centre</dt><dd><DisplayValue value={typeof data.testCenter === 'string' ? testCentreLabel(data.testCenter) : undefined} /></dd></div>
          <div><dt>Total application fee</dt><dd>{detail.application?.fee != null ? formatMoney(detail.application.fee) : '—'}</dd></div>
        </dl>
      </Card>
      <Card>
        <h2>3. Post-Specific Requirements</h2>
        <dl className="admin-detail-values">
          {Object.entries(sectionLabels).filter(([key]) => data[key] !== undefined).map(([key, label]) =>
            key === 'technical' && technical ? <Fragment key={key}>
              <TechnicalQualificationDetails technical={technical} />
              {valueAtPath(data, 'technical.pcaa') != null &&
                <div><dt>{licenceLabels.pcaa}</dt><dd><DisplayValue value={valueAtPath(data, 'technical.pcaa')} /></dd></div>}
            </Fragment> : <div key={key}><dt>{label}</dt><dd><DisplayValue value={data[key]} legacy={data.legacy === true} /></dd></div>)}
        </dl>
      </Card>
      {data.investigationExperience !== undefined && <Card>
        <h2>Aircraft Investigation Qualification &amp; Experience</h2>
        <DisplayValue value={data.investigationExperience} />
      </Card>}
      <Card>
        <h2>Mandatory / Additional documents to be uploaded</h2>
        {!currentDocuments.length && !olderDocuments.length && <p>—</p>}
        <DocumentGrid files={currentDocuments} />
        {!!olderDocuments.length && <>
          <h3>Older documents</h3>
          <DocumentGrid files={olderDocuments} />
        </>}
      </Card>
    </>}
  </>;
}

function DocumentGrid({ files }: { files: ApplicantDetail['documents'] }) {
  return <div className="admin-document-grid">{files.map((file) => <figure key={file.path + ':' + file.position}>
          <figcaption>{labelFor(file.path)}{file.position > 0 && ' (' + (file.position + 1) + ')'}</figcaption>
          {file.storageLegacy ? <p className="muted">File is being moved — check back later</p> :
          <a href={file.url} target="_blank" rel="noreferrer"
            aria-label={(file.contentType === 'application/pdf' ? 'View PDF: ' : 'View image: ') + labelFor(file.path) + ' ' + file.filename}>
            {/* Signed document URLs are short-lived and fetched directly. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {file.contentType === 'application/pdf' ? 'View PDF' : <img src={file.url} alt={labelFor(file.path)} referrerPolicy="no-referrer" loading="lazy" />}
          </a>}
          <div className="muted">{file.filename}</div>
        </figure>)}</div>;
}

export function ApplicantModal({ id, isSuper, onClose, onUpdate, onDelete }: {
  id: string; isSuper: boolean; onClose: () => void; onUpdate: () => void; onDelete?: (applicant: ApplicantToDelete) => void;
}) {
  const title = useId();
  const [detail, setDetail] = useState<ApplicantDetail | null>(null);
  const [error, setError] = useState('');
  const [decision, setDecision] = useState<PaymentDecision>();
  const [approved, setApproved] = useState(false);
  const [revision, reload] = useState(0);
  const refresh = useCallback(() => reload((version) => version + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/admin/applicants/' + encodeURIComponent(id), { signal: controller.signal });
        if (!response.ok) {
          const data: { error?: { message?: string } } = await response.json();
          throw new Error(data.error?.message ?? 'Could not load this application.');
        }
        const data: ApplicantDetail = await response.json();
        if (!controller.signal.aborted) {
          setDetail(data);
          setError('');
        }
      } catch (problem) {
        if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'Could not load this application.');
      }
    }
    void load();
    return () => controller.abort();
  }, [id, revision]);

  const payment = detail?.payment;
  const status = approved ? 'verified' : detail?.status;
  return <ModalDialog className="card applicant-dialog" titleId={title} onClose={onClose}>
    <div className="admin-dialog-header">
      <h2 id={title}>{detail?.displayName ?? 'Applicant details'}</h2>
      <button type="button" className="btn btn-outline" aria-label="Close application" onClick={onClose}>×</button>
    </div>
    {error && <Result tone="no">{error}</Result>}
    {!detail && !error && <p role="status">Loading applicant…</p>}
    {detail && <>
      <p>CNIC {detail.cnic ?? '—'} · Voucher {payment?.view.voucherNo ?? '—'} {status && <StatusBadge status={status} />}</p>
      <ApplicantSections detail={detail} />
      <Card>
        <h2>Voucher &amp; Payment</h2>
        {payment ? <VoucherVerificationPanel verification={payment} /> : <p>No voucher issued.</p>}
        {status === 'pending' && <p>Waiting for the candidate to upload a receipt.</p>}
        {approved && <ApprovalSuccess />}
        {status === 'unverified' && <div className="admin-controls">
          <button type="button" className="btn btn-approve" onClick={() => setDecision('approve')}>Approve payment</button>
          <button type="button" className="btn btn-reject" onClick={() => setDecision('reject')}>Reject</button>
        </div>}
        {status === 'rejected' && <button type="button" className="btn btn-approve" onClick={() => setDecision('verify-rejected')}>Mark as verified</button>}
      </Card>
      <Card>
        <h2>Edit history</h2>
        {!detail.edits.length && <p>No submitted edits.</p>}
        {detail.edits.map((edit) => <section key={edit.id}>
          <h3>{adminDate(edit.createdAt)}</h3>
          <div className="admin-table"><table className="acad">
            <thead><tr><th scope="col">Field</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
            <tbody>{edit.changedPaths.map((path) => <tr key={path}>
              <th scope="row">{labelFor(path)}</th><td><DisplayValue value={edit.before[path]} /></td>
              <td><DisplayValue value={edit.after[path]} /></td>
            </tr>)}</tbody>
          </table></div>
        </section>)}
      </Card>
      {onDelete && status && (isSuper || !hasPaymentRecord(status)) && <button type="button" className="btn btn-reject"
        onClick={() => onDelete({ id, name: detail.displayName, cnic: detail.cnic, status,
          voucherNo: payment?.view.voucherNo ?? null, amount: payment?.amount ?? null })}>Delete applicant</button>}
      {decision && payment && <ApprovePayment name={detail.displayName} payment={payment} decision={decision} close={() => setDecision(undefined)}
        onApproved={() => { setApproved(decision !== 'reject'); refresh(); onUpdate(); }} onConflict={() => { refresh(); onUpdate(); }} />}
    </>}
  </ModalDialog>;
}
