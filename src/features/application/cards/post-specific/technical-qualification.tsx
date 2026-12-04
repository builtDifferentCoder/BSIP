import { FieldMessage, FileField, Locked, Required, useField } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { licenceCategoriesFor } from '../../logic/derive';
import { CheckLine, PostInput, setPostField } from './fields';

const pcaaFiles = ['technical.pcaa.photo', 'technical.pcaa.validUptoPhoto'] as const;

export function TechnicalQualification({ app, today }: { app: ApplicationUI; today: string }) {
  const technical = app.values.technical;
  const choices = licenceCategoriesFor(app.values.posts ?? []);
  const licences = technical?.licences ?? [];
  const { disabled, locked, message } = useField({ app, path: 'technical.licences' });
  const noneMessage = useField({ app, path: 'technical.none' }).message;
  return <div>
    <h3>Technical Qualification <Required /></h3>
    <p className="hint">Tick every licence category you hold. For each one, fill in its training details below.</p>
    <div className="radioline" role="group" aria-label="Technical Qualification">
      {choices.map((category, index) => {
        const checked = category === 'None' ? !!technical?.none : licences.some((licence) => licence.category === category);
        return <label key={category}>
          <input type="checkbox" id={category === 'None' ? 'technical.none' : index === 0 ? 'technical.licences' : undefined}
            checked={checked} disabled={disabled} onChange={(event) => {
              const selected = event.currentTarget.checked;
              if (category === 'None') void app.changeLicences([], selected);
              else {
                const current = app.form.getValues('technical.licences') ?? [];
                void app.changeLicences(selected ? [...current, { category }] : current.filter((licence) => licence.category !== category), false);
              }
            }} />
          {' '}{category === 'ATC' ? 'ATC Course Qualified' : category}
        </label>;
      })}
    </div>
    {locked && <Locked />}
    <FieldMessage path="technical.licences" message={message} />
    <FieldMessage path="technical.none" message={noneMessage} />
    <p className="muted">If you select <b>None</b>, your application will still be accepted — but you will be automatically rejected for the examination test.</p>
    {licences.map((licence, index) => {
      const path = `technical.licences.${index}` as const;
      return <div className="orgblock" key={licence.category}>
        <h4 id={path + '.category'} tabIndex={-1}>{licence.category} — training details</h4>
        <PostInput app={app} path={`${path}.institute`} label="Name of training institute" maxLength={120} required />
        <PostInput app={app} path={`${path}.supervisor`} label="Name of supervisor" maxLength={80} required />
        <FileField app={app} path={`${path}.certificate`} label="Technical qualification certificate" required />
        <div className="row2">
          <PostInput app={app} path={`${path}.from`} label="From" type="date" max={licence.to || today} required />
          <PostInput app={app} path={`${path}.to`} label="To" type="date" min={licence.from || undefined} max={today} required />
        </div>
        {(licence.category === 'Equivalent' || licence.category === 'Others') &&
          <PostInput app={app} path={`${path}.speciality`} label="Please specify (speciality in aircraft maintenance)" required />}
      </div>;
    })}
    <h3>PCAA Licence</h3>
    <CheckLine app={app} path="technical.pcaa.holder" label="I am a PCAA licence holder." afterChange={(checked) => {
      if (!checked) {
        setPostField(app, 'technical.pcaa', { holder: false });
        app.clearPendingFiles([...pcaaFiles]);
      }
    }} />
    {technical?.pcaa?.holder && <div>
      <PostInput app={app} path="technical.pcaa.number" label="PCAA licence number" placeholder="e.g. PCAA-B1-12345" required />
      <CheckLine app={app} path="technical.pcaa.valid" label="My licence is valid & PCAA certified." required afterChange={(checked) => {
        if (!checked) {
          setPostField(app, 'technical.pcaa.photo', undefined);
          setPostField(app, 'technical.pcaa.validUptoPhoto', undefined);
          app.clearPendingFiles([...pcaaFiles]);
        }
      }} />
      {technical.pcaa.valid && <>
        <FileField app={app} path="technical.pcaa.photo" label="Licence photograph" required />
        <FileField app={app} path="technical.pcaa.validUptoPhoto" label="Valid-upto photograph" required />
      </>}
    </div>}
  </div>;
}
