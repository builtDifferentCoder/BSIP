import { FieldMessage, Locked, Required, useField } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { licenceLabels, militarySpecialities, noQualificationWarning, qualificationInstituteLabel, postQualificationCategories, qualificationCategoryLabel, technicalQualificationCodes, technicalQualificationLabels } from '../../data/technical-qualifications';
import { visibleBlocks } from '../../logic/derive';
import { readTechnicalQualification } from '../../schema/licence-drafts';
import { CheckLine, PostInput, PostSelect, setPostField } from './fields';
import { TechnicalQualificationDetails } from './technical-qualification-details';

export function TechnicalQualification({ app }: { app: ApplicationUI }) {
  const path = 'technical.qualifications';
  const qualifications = app.values.technical?.qualifications ?? [];
  const posts = app.values.posts ?? [];
  const categories = [...new Set(posts.flatMap((post) =>
    postQualificationCategories(post, app.values.postLicenceStreams).map(qualificationCategoryLabel)))];
  const { locked, disabled, message } = useField({ app, path });
  const historical = locked && !qualifications.length && readTechnicalQualification(app.values.technical);
  return <div>
    <h3>Technical Qualification <Required /></h3>
    {historical ? <dl><TechnicalQualificationDetails technical={historical} /></dl> : <>
      <p className="hint">Your selected post(s) require: {categories.join(', ')}. Tick every qualification you hold.</p>
      <div role="group" aria-label="Technical Qualification">
        {technicalQualificationCodes.map((code, position) => {
          const index = qualifications.findIndex((row) => row.code === code);
          const label = technicalQualificationLabels[code];
          const id = position === 0 ? path : path + '-' + code;
          return <div key={code}>
            <div className="checkline">
              <input type="checkbox" id={id} checked={index >= 0} disabled={disabled}
                aria-invalid={!!message} aria-describedby={message ? path + '-error' : undefined}
                onChange={(event) => {
                  const current = app.form.getValues(path) ?? [];
                  const rows = !event.currentTarget.checked ? current.filter((row) => row.code !== code) :
                    code === 'NONE' ? [{ code }] : [...current.filter((row) => row.code !== 'NONE'), { code, institute: '' }];
                  setPostField(app, path, rows.length ? rows : undefined);
                  app.invalidate();
                }} />
              <label htmlFor={id}>{label}</label>
            </div>
            {index >= 0 && code !== 'NONE' && <div className="ml-[24px]">
              <PostInput app={app} path={`technical.qualifications.${index}.institute`}
                label={label + ' — ' + qualificationInstituteLabel} required maxLength={120} />
              {code === 'EQUIVALENT' && <PostInput app={app} path={`technical.qualifications.${index}.speciality`}
                label="Please specify (speciality in aircraft maintenance)" required
                placeholder="e.g. Specialist trade equivalent to B1 or B2" />}
              {code === 'MILITARY' && <PostSelect app={app} path={`technical.qualifications.${index}.militarySpeciality`}
                label="Military speciality" choices={militarySpecialities} required />}
            </div>}
          </div>;
        })}
      </div>
      <p className="muted">{noQualificationWarning}</p>
    </>}
    {locked && <Locked />}
    <FieldMessage path={path} message={message} />
    {visibleBlocks(posts).technical && <>
      <h3>{licenceLabels.pcaa}</h3>
      <CheckLine app={app} path="technical.pcaa.holder" label={licenceLabels.holder} afterChange={(checked) => {
        if (!checked) setPostField(app, 'technical.pcaa', { holder: false });
      }} />
      {app.values.technical?.pcaa?.holder && <>
        <PostInput app={app} path="technical.pcaa.number" label="PCAA licence number" placeholder="e.g. PCAA-B1-12345" required />
        <CheckLine app={app} path="technical.pcaa.valid" label={licenceLabels.valid} required />
      </>}
    </>}
  </div>;
}
