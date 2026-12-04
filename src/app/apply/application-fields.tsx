'use client';

import type { CSSProperties, InputHTMLAttributes, ReactNode } from 'react';
import { useController, type FieldPath } from 'react-hook-form';
import { FieldMessage, FileField as UploadField, Required } from '@/components/ui/FileField';
import { formatMoney, site } from '@/config/site';
import type { ApplicationConfig } from '@/features/application/config';
import { cities } from '@/features/application/data/cities';
import { composePermanentAddress } from '@/features/application/logic/address';
import { districts, provinces } from '@/features/application/data/districts';
import { postFor, postKeys, type PostKey } from '@/features/application/data/posts';
import { isLockedPath, valueAtPath } from '@/features/application/locked-fields';
import { ageParts, ageText } from '@/features/application/logic/age';
import { experienceRequired, licenceCategoriesFor, qualificationOptionsFor, totalFee } from '@/features/application/logic/derive';
import { blockedPostLicence } from '@/features/application/post-licences';
import type { DraftValues } from '@/features/application/schema/draft';
import type { FileRef } from '@/features/application/schema/file-ref';
import { testCentreGroups, testCentreLabel } from '@/features/application/test-centers';
import type { ApplicationUI, CardSave } from './application-form';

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
  const locked = app.submitted && isLockedPath(path);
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
  groups?: typeof testCentreGroups;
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

export function FileField({ app, path, label, required, multiple, photo, bare, className, style, onPick, showRequiredMark = true }: Omit<Label, 'path'> & {
  path: Parameters<ApplicationUI['pick']>[0]; multiple?: boolean; photo?: boolean; bare?: boolean;
  className?: string; style?: CSSProperties; onPick?: () => void; showRequiredMark?: boolean;
}) {
  const { locked, message, disabled } = useField({ app, path });
  const persisted = valueAtPath(app.values, path) as FileRef | FileRef[] | undefined;
  const files = Array.isArray(persisted) ? persisted : persisted ? [persisted] : [];
  const accept = site.allowedUploadTypes.filter((extension) => !photo || extension !== '.pdf').join(',');
  return <UploadField path={path} label={label} accept={accept} required={required} multiple={multiple} bare={bare}
    className={className} style={style} showRequiredMark={showRequiredMark} disabled={disabled} message={message}
    lockedNote={locked ? 'Cannot be changed after submission' : undefined}
    files={files} pending={app.pending[path]} status={app.statuses[path]} pick={(selected) => {
      if (selected.length) onPick?.();
      app.pick(path, selected);
    }} />;
}

export function PersonalCard({ app, config, save }: CardSave & { config: ApplicationConfig }) {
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
      <InputField app={app} path="personal.cnic" label="CNIC number (13 digits, without dashes)"
        inputMode="numeric" maxLength={13} placeholder="3520212345678" required />
      <InputField app={app} path="personal.passportNumber" label="Passport number (optional)" placeholder="e.g. AB1234567" />
    </div>
    <div className="row2">
      <SelectField app={app} path="personal.gender" label="Gender" choices={['Male', 'Female', 'Transgender']} required />
      <InputField app={app} path="personal.mobile" label="Mobile number" type="tel"
        inputMode="numeric" maxLength={11} placeholder="03001234567" required />
    </div>
    <InputField app={app} path="personal.email" label="Email (optional)" type="email" autoComplete="email" />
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
      <InputField app={app} path="personal.domicile" label="Domicile" required />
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
    {save}
  </ApplicationCard>;
}

const technicalPost = (key: PostKey) => ['tech', 'medical', 'hf'].includes(postFor(key).group);

export function PostsCard({ app, feePerPost, save }: CardSave & { feePerPost: number }) {
  const selected = app.values.posts ?? [];
  const blocked = blockedPostLicence(selected.map((key) => postFor(key).licCat));
  const { locked, disabled, message } = useField({ app, path: 'posts' });
  const fee = formatMoney(feePerPost);
  function toggle(key: PostKey, checked: boolean) {
    const next = postKeys.filter((candidate) => candidate === key ? checked : selected.includes(candidate));
    const relevant = app.form.getValues('relevantQualification');
    if (relevant && !qualificationOptionsFor(next).some((option) => option.value === relevant)) {
      app.form.setValue('relevantQualification', '');
      app.form.setValue('relevantQualificationOther', '');
    }
    const licence = app.form.getValues('technical.qualification');
    if (licence && !licenceCategoriesFor(next).includes(licence)) app.form.setValue('technical.qualification', undefined);
    app.form.setValue('posts', next.length ? next : undefined, { shouldDirty: true, shouldValidate: true });
    app.invalidate();
  }
  function group(technical: boolean) {
    return <>
      <h3>{technical ? 'Technical posts (BPS-15 to BPS-11)' : 'Non-technical posts (BPS-15 to BPS-04)'}</h3>
      {postKeys.filter((key) => technicalPost(key) === technical).map((key) => {
        const post = postFor(key);
        return <div className="checkline post-chk-row" key={key}>
          <input type="checkbox" className="post-chk" id={key === postKeys[0] ? 'posts' : 'post-' + key}
            checked={selected.includes(key)} disabled={disabled || (!!blocked && post.licCat === blocked)}
            onChange={(event) => toggle(key, event.currentTarget.checked)} />
          <label htmlFor={key === postKeys[0] ? 'posts' : 'post-' + key}>
            <b>{post.label}</b> — {post.seats} {post.seats > 1 ? 'posts' : 'post'} &nbsp;|&nbsp; Fee: <b>{fee}</b>
            {' '}&nbsp;|&nbsp; Skill test: {post.skill}
            {post.licCat && <> &nbsp;|&nbsp; Licence: <b>{post.licCat}</b></>}
          </label>
        </div>;
      })}
    </>;
  }

  return <ApplicationCard step={2} title="Posts Applied For">
    <p className="hint">Tick one or more posts. The fee is {fee} per post — the total fee below updates automatically as you tick. The rest of the form changes according to the posts you tick.</p>
    {group(true)}
    {group(false)}
    {locked && <Locked />}
    <FieldMessage path="posts" message={message} />
    {(blocked === 'B1' || blocked === 'B2') && !locked && <div className="notebox" role="status">
      {blocked}-only posts are unavailable while a {blocked === 'B1' ? 'B2' : 'B1'}-only post is selected.
    </div>}
    <div className="notebox"><b>Example:</b> tick any 2 posts and the total fee becomes {formatMoney(2 * feePerPost)}. Tick 3 posts and it is {formatMoney(3 * feePerPost)} — {fee} for every post you tick.</div>
    {!!selected.length && <div className="reqbox">
      <b>Your selected posts ({selected.length}):</b>
      <ul>{selected.map((key) => {
        const post = postFor(key);
        return <li key={key}><b>{post.label}</b> — Fee {fee} &nbsp;|&nbsp; {post.skill} &nbsp;|&nbsp; {post.eduText}
          {post.licCat && <> &nbsp;|&nbsp; Licence: {post.licCat}</>}</li>;
      })}</ul>
      <b>Total fee: {formatMoney(totalFee(selected, feePerPost))}</b> — {fee} per post ticked.
    </div>}
    <TestCentreField app={app} />
    {save}
  </ApplicationCard>;
}

export function DocumentsCard({ app, save }: CardSave) {
  return <ApplicationCard step={4} title="Supporting Documents">
    <p className="hint">Attach clear scans / photos (JPG, PNG or PDF, each up to {site.maxUploadMb} MB). The photograph, CNIC front/back and domicile scan are uploaded in Step 1, with the fields they belong to.</p>
    <FileField app={app} path="documents.degrees" label="Academic degrees / result cards" multiple required />
    <FileField app={app} path="documents.experience" label="Experience certificate(s)" multiple
      required={experienceRequired(app.values.posts ?? [])} />
    {save}
  </ApplicationCard>;
}

function TestCentreField({ app }: { app: ApplicationUI }) {
  const saved = app.submitted ? app.values.testCenter : undefined;
  const legacy = saved && !testCentreGroups.some(({ choices }) => choices.some(({ id }) => id === saved));
  return <SelectField app={app} path="testCenter" label="Preferred test centre" required
    placeholder="— Select a test centre —" groups={testCentreGroups}
    choices={legacy ? [{ value: saved, label: testCentreLabel(saved) }] : []} />;
}
