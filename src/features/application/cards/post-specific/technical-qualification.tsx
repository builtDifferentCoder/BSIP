import { FieldMessage, FileField, Locked, Required, useField } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { needsLicenceSpeciality, selectedLicenceCategories, technicalQualifications } from '../../logic/derive';
import { CheckLine, PostInput, PostRadio, setPostField } from './fields';

const pcaaFiles = ['technical.pcaa.photo', 'technical.pcaa.validUptoPhoto'] as const;

export function TechnicalQualification({ app }: { app: ApplicationUI }) {
  const technical = app.values.technical;
  const categories = selectedLicenceCategories(app.values.posts ?? [], app.values.postLicenceStreams);
  const { locked, message } = useField({ app, path: 'technical.qualification' });
  return <div>
    <h3>Technical Qualification <Required /></h3>
    <p className="hint">Your selected technical post(s) require: {categories.join(' / ')}.</p>
    <div className="radioline" role="radiogroup" aria-label="Technical Qualification" aria-required="true">
      {(locked && technical?.qualification === 'B1/B2' ? [...technicalQualifications, 'B1/B2'] as const : technicalQualifications).map((choice, index) => <label key={choice}>
        <PostRadio app={app} path="technical.qualification" label={choice} choice={choice} first={index === 0} beforeChange={() => {
          if (!needsLicenceSpeciality(choice)) setPostField(app, 'technical.speciality', undefined);
          if (choice === 'None') {
            setPostField(app, 'technical.certificate', undefined);
            app.clearPendingFiles(['technical.certificate']);
          }
        }} /> {choice}
      </label>)}
    </div>
    {locked && <Locked />}
    <FieldMessage path="technical.qualification" message={message} />
    {needsLicenceSpeciality(technical?.qualification) &&
      <PostInput app={app} path="technical.speciality" label="Please specify (speciality in aircraft maintenance)"
        placeholder="e.g. Airframe / Avionics speciality" required />}
    <p className="muted">If you select <b>None</b>, your application will still be accepted — but you will be automatically rejected for the examination test.</p>
    <PostInput app={app} path="technical.trainingInstitute" label="Training institute"
      placeholder="Name of the training institute" maxLength={120} />
    {technical?.qualification !== 'None' &&
      <FileField app={app} path="technical.certificate" label="Technical qualification certificate" required />}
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
