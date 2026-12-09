'use client';

import { Fragment, useEffect, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react';
import { useController, type FieldPath } from 'react-hook-form';
import { FieldMessage, FileField as UploadField, Required } from '@/components/ui/FileField';
import { formatMoney, site } from '@/config/site';
import type { ApplicationConfig } from '@/features/application/config';
import { cities } from '@/features/application/data/cities';
import { composePermanentAddress } from '@/features/application/logic/address';
import { districts, provinces } from '@/features/application/data/districts';
import { domicileGroups, isDomicile } from '@/features/application/data/domiciles';
import { licenceStreams, postLabel, requiresStreams, streamsFor } from '@/features/application/data/post-streams';
import { isMultipleApplicationFile } from '@/features/application/schema/file-fields';
import { postFor, postKeys, technicalPost, type PostKey } from '@/features/application/data/posts';
import { disabilityOptions, legacyNmdQuota, nmdQuota, quotas, religions } from '@/features/application/data/quotas';
import { documents, technicalDocuments } from '@/features/application/data/documents';
import { testSelectionNotice } from '@/features/application/data/terms';
import { feeBreakdown } from '@/features/application/logic/fees';
import { stepTitles } from '@/features/application/steps';
import { closedCentreMessage, isLockedPath, valueAtPath } from '@/features/application/locked-fields';
import { ageParts, ageText } from '@/features/application/logic/age';
import { totalFee } from '@/features/application/logic/derive';
import { formatCnic } from '@/features/application/schema/cnic';
import type { DraftValues } from '@/features/application/schema/draft';
import type { FileRef } from '@/features/application/schema/file-ref';
import { testCentreGroups, testCentreLabel, testCenters } from '@/features/application/test-centers';
import type { ApplicationUI } from './application-form';

type Path = FieldPath<DraftValues>;
type Label = { app: ApplicationUI; path: Path; label: string; required?: boolean };

export { FieldMessage, Required };

export function ApplicationCard({ step, title, children, id, tabIndex }: {
  step: number; title: string; children?: ReactNode; id?: string; tabIndex?: number;
}) {
  return <section className="card" id={id} tabIndex={tabIndex}>
    <h2><span className="step">{step}</span> {title}</h2>
    {children}
  </section>;
}

export function Locked() {
  return <span className="muted">Cannot be changed after submission</span>;
}

export function useField({ app, path }: Pick<Label, 'app' | 'path'>) {
  const locked = app.submitted && (isLockedPath(path) || (path === 'testCenter' && !app.testCentreEditable));
  const message = app.form.getFieldState(path, app.form.formState).error?.message;
  return { locked, message, disabled: locked || !app.ready || app.busy };
}

function FieldLabel({ path, label, required }: Omit<Label, 'app'>) {
  return <label htmlFor={path}>{label}{required && <Required />}</label>;
}

function InputField({ app, path, label, required, ...input }: Label &
  Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'placeholder' | 'autoComplete' | 'inputMode' | 'maxLength' | 'aria-describedby' | 'readOnly' | 'value'>) {
  const { locked, message, disabled } = useField({ app, path });
  return <div>
    <FieldLabel path={path} label={label} required={required} />
    <input {...input} id={path} {...app.form.register(path)} disabled={disabled} aria-required={required}
      aria-invalid={!!message} aria-describedby={message ? path + '-error' : input['aria-describedby']} />
    {locked && <Locked />}
    <FieldMessage path={path} message={message} />
  </div>;
}

function SelectField({ app, path, label, required, choices, placeholder = '— Select —', unavailable, onChange, groups }: Label & {
  choices: readonly (string | { value: string; label: string })[];
  groups?: readonly { province: string; choices: readonly { id: string; label: string }[] }[];
  placeholder?: string; unavailable?: boolean; onChange?: () => void;
}) {
  const { locked, message, disabled } = useField({ app, path });
  const { field } = useController({ control: app.form.control, name: path });
  return <div>
    <FieldLabel path={path} label={label} required={required} />
    <select id={path} {...field} value={typeof field.value === 'string' ? field.value : ''} disabled={disabled || unavailable} aria-required={required}
      aria-invalid={!!message} aria-describedby={message ? path + '-error' : undefined} onChange={(event) => {
        field.onChange(event);
        onChange?.();
      }}>
      <option value="">{placeholder}</option>
      {choices.map((choice) => typeof choice === 'string' ? <option key={choice}>{choice}</option> :
        <option key={choice.value} value={choice.value}>{choice.label}</option>)}
      {groups?.map(({ province, choices }) => <optgroup key={province} label={province}>
        {choices.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </optgroup>)}
    </select>
    {locked && <Locked />}
    <FieldMessage path={path} message={message} />
  </div>;
}

export function FileField({ app, path, label, required, multiple, photo, bare, className, style, onPick, hint, showRequiredMark = true }: Omit<Label, 'path'> & {
  path: Parameters<ApplicationUI['pick']>[0]; multiple?: boolean; photo?: boolean; bare?: boolean;
  className?: string; style?: CSSProperties; hint?: string; onPick?: () => void; showRequiredMark?: boolean;
}) {
  const { locked, message, disabled } = useField({ app, path });
  const persisted = valueAtPath(app.values, path) as FileRef | FileRef[] | undefined;
  const files = Array.isArray(persisted) ? persisted : persisted ? [persisted] : [];
  const accept = path === 'documents.bundle' ? '.pdf' : site.allowedUploadTypes.filter((extension) => !photo || extension !== '.pdf').join(',');
  return <UploadField path={path} label={label} accept={accept} hint={hint} required={required} multiple={multiple ?? isMultipleApplicationFile(path)} bare={bare}
    className={className} style={style} showRequiredMark={showRequiredMark} disabled={disabled} message={message}
    lockedNote={locked ? 'Cannot be changed after submission' : undefined}
    files={files} remove={(source, index) => app.removeFile(path, source, index)} pending={app.pending[path]} status={app.statuses[path]} pick={(selected) => {
      if (selected.length) onPick?.();
      app.pick(path, selected);
    }} />;
}

export function PersonalCard({ app, accountCnic, config }: { app: ApplicationUI; accountCnic: string; config: ApplicationConfig }) {
  const address = app.values.personal?.address;
  const province = address?.province;
  const age = ageParts(app.values.personal?.dateOfBirth, config);
  return <ApplicationCard step={1} title="Personal Information">
    <InputField app={app} path="personal.fullName" label="Full name" autoComplete="name" required />
    <FileField app={app} path="personal.photo" label="Passport-size photograph" photo required />
    <div className="row2">
      <InputField app={app} path="personal.fatherName" label="Father / husband name (as per CNIC)" required />
      <div>
        <InputField app={app} path="personal.dateOfBirth" label="Date of birth (DD/MM/YYYY)" type="date" aria-describedby="ageLine" required />
        <p className="muted" id="ageLine" style={{ marginTop: 4 }} aria-live="polite">{age ?
          'Your age as of ' + (config.closingDate ? 'closing date (' + config.closingDate + ')' : 'today') + ': ' + ageText(age) + '.' :
          'Your age will appear here once you enter your date of birth.'}</p>
      </div>
    </div>
    <div className="row2">
      <div>
        <label htmlFor="personal.cnic">CNIC number</label>
        <input id="personal.cnic" value={formatCnic(accountCnic)} readOnly aria-describedby="account-cnic-note" />
        <span className="muted" id="account-cnic-note">From your account</span>
      </div>
      <InputField app={app} path="personal.passportNumber" label="Passport number (optional)" placeholder="e.g. AB1234567" />
    </div>
    <div className="row2">
      <SelectField app={app} path="personal.gender" label="Gender" choices={['Male', 'Female', 'Transgender']} required />
      <SelectField app={app} path="personal.religion" label="Religion" choices={religions} required />
      <SelectField app={app} path="personal.disability" label="Disability" choices={disabilityOptions} required />
      <InputField app={app} path="personal.mobile" label="Mobile number" type="tel"
        inputMode="numeric" maxLength={11} placeholder="03001234567" required />
    </div>
    <InputField app={app} path="personal.email" label="Email" required type="email" autoComplete="email" />
    <h3>Postal Address</h3>
    <p className="hint">Enter your permanent address, tehsil, province, city, district and domicile, then your temporary address.</p>
    <InputField app={app} path="personal.address.permanentAddress" label="Permanent address"
      placeholder="House no., street, area / mohallah" maxLength={200} required />
    <InputField app={app} path="personal.address.tehsil" label="Tehsil / suburb" required />
    <SelectField app={app} path="personal.address.province" label="Province" choices={provinces} required onChange={() => {
      app.form.setValue('personal.address.city', '');
      app.form.setValue('personal.address.cityOther', '');
      app.form.setValue('personal.address.district', '');
      app.form.setValue('personal.address.districtOther', '');
    }} />
    <SelectField app={app} path="personal.address.city" label="City" unavailable={!province} required
      placeholder={province ? '— Select city —' : '— Select province first —'}
      choices={province ? [...cities[province], { value: 'Other', label: 'Other — specify city' }] : []}
      onChange={() => { if (app.form.getValues('personal.address.city') !== 'Other') app.form.setValue('personal.address.cityOther', ''); }} />
    {address?.city === 'Other' && <InputField app={app} path="personal.address.cityOther"
      label="Please specify your city" maxLength={60} required />}
    <div className="row2">
      <div>
        <SelectField app={app} path="personal.address.district" label="District" unavailable={!province} required
          placeholder={province ? '— Select district —' : '— Select province first —'}
          choices={province ? [...districts[province], { value: 'Other', label: 'Other — specify district' }] : []}
          onChange={() => { if (app.form.getValues('personal.address.district') !== 'Other') app.form.setValue('personal.address.districtOther', ''); }} />
        {address?.district === 'Other' && <InputField app={app} path="personal.address.districtOther"
          label="Please specify your district" placeholder="Write your district name" required />}
      </div>
      <div>
        <DomicileField app={app} />
        <SelectField app={app} path="personal.quota" label="Quota" required
          choices={app.submitted && app.values.personal?.quota === legacyNmdQuota
            ? quotas.map((quota) => quota === nmdQuota ? { value: legacyNmdQuota, label: quota } : quota)
            : quotas} />
      </div>
    </div>
    <label className="checkline">
      <input type="checkbox" id="personal.address.sameAsPermanent" checked={!!address?.sameAsPermanent}
        disabled={!app.ready || app.busy} onChange={(event) => {
          app.form.setValue('personal.address.temporaryAddress', composePermanentAddress(address ?? {}), { shouldDirty: true });
          app.form.setValue('personal.address.sameAsPermanent', event.target.checked, { shouldDirty: true });
        }} />
      Same as permanent address
    </label>
    <InputField app={app} path="personal.address.temporaryAddress" label="Temporary / current address" maxLength={300}
      value={address?.sameAsPermanent ? composePermanentAddress(address) : (address?.temporaryAddress ?? '')}
      readOnly={!!address?.sameAsPermanent} required />
  </ApplicationCard>;
}


export function PostsCard({ app, feePerPost }: { app: ApplicationUI; feePerPost: number }) {
  const selected = app.values.posts ?? [];
  const { locked, disabled, message } = useField({ app, path: 'posts' });
  const fee = formatMoney(feePerPost);
  const legacyFee = app.submitted && !app.values.technical?.qualifications;
  function toggle(key: PostKey, checked: boolean) {
    const next = postKeys.filter((candidate) => candidate === key ? checked : selected.includes(candidate));
    void app.changePosts(next);
  }
  function group(technical: boolean) {
    return <>
      <h3>{technical ? 'Technical posts' : 'Non-technical posts'} ({site.postRange})</h3>
      {postKeys.filter((key) => technicalPost(key) === technical).map((key) => {
        const post = postFor(key);
        const streamPath = `postLicenceStreams.${key}` as const;
        const checked = selected.includes(key);
        const streams = streamsFor(key, app.values.postLicenceStreams);
        const streamError = app.form.getFieldState(streamPath, app.form.formState).error?.message;
        return <Fragment key={key}><div className="checkline post-chk-row">
          <input type="checkbox" className="post-chk" id={key === postKeys[0] ? 'posts' : 'post-' + key}
            checked={checked} disabled={disabled}
            onChange={(event) => toggle(key, event.currentTarget.checked)} />
          <label htmlFor={key === postKeys[0] ? 'posts' : 'post-' + key}>
            <b>{post.label}</b> — {post.seats} {post.seats > 1 ? 'posts' : 'post'}
            {' '}&nbsp;|&nbsp; Skill test: {post.skill}
            {post.licCat && !requiresStreams(key) && <> &nbsp;|&nbsp; <b>{post.licCat}</b></>}
          </label>
        </div>
          {requiresStreams(key) && <div className="ml-[24px]">
            <div className="checkline" role="group" aria-label={'Licence streams for ' + post.label}>
              {licenceStreams.map((stream, index) => <label key={stream}>
                <input type="checkbox" id={index ? undefined : streamPath} checked={streams.includes(stream)}
                  disabled={disabled || !checked} aria-invalid={!!streamError} aria-describedby={streamError ? streamPath + '-error' : undefined}
                  onChange={(event) => {
                    const { checked } = event.currentTarget;
                    const choices = licenceStreams.filter((choice) => choice === stream ? checked : streams.includes(choice));
                    const next = { ...app.values.postLicenceStreams };
                    if (choices.length) next[key] = choices;
                    else delete next[key];
                    app.changeStreams(next);
                  }} /> {stream}
              </label>)}
            </div>
            <FieldMessage path={streamPath} message={streamError} />
          </div>}
        </Fragment>;
      })}
    </>;
  }

  return <ApplicationCard step={2} title="Posts Applied For">
    <p className="hint">Tick one or more posts. The fee is {fee} per category. The total updates as you select posts and streams. The rest of the form changes according to the posts you tick.</p>
    {group(true)}
    {group(false)}
    {locked && <Locked />}
    <FieldMessage path="posts" message={message} />
    <div className="notebox"><b>Example:</b> two ATS posts cost {fee} together. Applying for B1 and B2 costs {formatMoney(2 * feePerPost)}.</div>
    {!!selected.length && <div className="reqbox">
      <b>Your selected posts ({selected.length}):</b>
      <ul>{selected.map((key) => {
        const post = postFor(key);
        return <li key={key}><b>{postLabel(key, app.values.postLicenceStreams)}</b> &nbsp;|&nbsp; {post.skill} &nbsp;|&nbsp; {post.eduText}
          {post.licCat && !requiresStreams(key) && <> &nbsp;|&nbsp; <b>{post.licCat}</b></>}</li>;
      })}</ul>
      {!legacyFee && <ul>{feeBreakdown(selected, app.submittedFeeRate ?? feePerPost, app.values.postLicenceStreams).map(({ category, fee }) =>
        <li key={category}>{category} — {formatMoney(fee)}</li>)}</ul>}
      <b>Total fee: {formatMoney(app.submittedFee ?? totalFee(selected, feePerPost, app.values.postLicenceStreams))}</b>
    </div>}
    <TestCentreField app={app} />
  </ApplicationCard>;
}

export function DocumentsCard({ app, step }: { app: ApplicationUI; step: number }) {
  const technical = (app.values.posts ?? []).some(technicalPost);
  return <ApplicationCard step={step} title={stepTitles.documents}>
    <ol>{(technical ? [...documents, ...technicalDocuments] : documents).map((item) => <li key={item}>{item}</li>)}</ol>
    <p className="muted">{testSelectionNotice}</p>
    <FileField app={app} path="documents.bundle" label="All documents (single PDF)" required
      hint={`Scan all the documents above into ONE PDF file, up to ${site.documentsPdfMaxMb} MB. Tip: scan in black & white at 150 dpi to keep the file small.`} />
  </ApplicationCard>;
}

function DomicileField({ app }: { app: ApplicationUI }) {
  const saved = app.values.personal?.domicile;
  // Keep an older free-text domicile visible so saved and submitted forms still show it.
  const legacy = saved && !isDomicile(saved) ? [{ value: saved, label: saved + ' (previous entry)' }] : [];
  return <SelectField app={app} path="personal.domicile" label="Domicile" required
    placeholder="— Select domicile —" groups={domicileGroups} choices={legacy} />;
}

function TestCentreField({ app }: { app: ApplicationUI }) {
  const current = app.values.testCenter;
  const offered = !current || testCenters.includes(current);
  // A draft holding a centre that is no longer offered is cleared so the candidate chooses again.
  useEffect(() => {
    if (!app.submitted && !offered) app.form.setValue('testCenter', '', { shouldDirty: true });
  }, [app.submitted, offered, app.form]);
  const saved = app.submitted ? current : undefined;
  const legacy = saved && !testCentreGroups.some(({ choices }) => choices.some(({ id }) => id === saved));
  return <><SelectField app={app} path="testCenter" label="Preferred test centre" required
    placeholder="— Select a test centre —" groups={testCentreGroups}
    choices={legacy ? [{ value: saved, label: testCentreLabel(saved) }] : []} />
    {app.submitted && !app.testCentreEditable && <p className="muted">{closedCentreMessage}</p>}
  </>;
}
