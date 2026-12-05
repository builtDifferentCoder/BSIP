import { FieldMessage, FileField, Locked, Required, useField } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { licenceHasDetails, requiredLicenceBlocks } from '../../logic/derive';
import { CheckLine, PostInput, setPostField } from './fields';

const pcaaFiles = ['technical.pcaa.photo', 'technical.pcaa.validUptoPhoto'] as const;

export function TechnicalQualification({ app, today }: { app: ApplicationUI; today: string }) {
  const technical = app.values.technical;
  const { required: mandatory, either } = requiredLicenceBlocks(app.values.posts ?? []);
  const licences = technical?.licences ?? [];
  const { locked, message } = useField({ app, path: 'technical.licences' });
  return <div>
    <h3 id="technical.licences" tabIndex={-1}>Technical Qualification <Required /></h3>
    <p className="hint">Fill in the training details for the licence required by the posts you ticked.</p>
    {either && <p className="hint">Fill in at least one: B1 or B2.</p>}
    {locked && <Locked />}
    <FieldMessage path="technical.licences" message={message} />
    {licences.map((licence, index) => {
      const path = `technical.licences.${index}` as const;
      if (!licence.category) return null;
      const required = mandatory.includes(licence.category) || licenceHasDetails(licence) ||
        !!app.pending[`${path}.certificate`]?.length;
      return <div className="orgblock" key={licence.category}>
        <h4 id={path + '.category'} tabIndex={-1}>{licence.category} — training details</h4>
        <PostInput app={app} path={`${path}.institute`} label="Name of training institute" maxLength={120} required={required} />
        <PostInput app={app} path={`${path}.supervisor`} label="Name of supervisor" maxLength={80} required={required} />
        <FileField app={app} path={`${path}.certificate`} label="Technical qualification certificate" required={required} />
        <div className="row2">
          <PostInput app={app} path={`${path}.from`} label="From" type="date" max={licence.to || today} required={required} />
          <PostInput app={app} path={`${path}.to`} label="To" type="date" min={licence.from || undefined} max={today} required={required} />
        </div>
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
