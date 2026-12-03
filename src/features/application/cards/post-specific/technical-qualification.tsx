import { FileField, Required } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { licenceCategoriesFor } from '../../logic/derive';
import { trainingDateError, trainingDuration } from '../../training-duration';
import { CheckLine, PostInput, RadioLine, setPostField } from './fields';

const pcaaFiles = ['technical.pcaa.photo', 'technical.pcaa.validUptoPhoto'] as const;

export function TechnicalQualification({ app }: { app: ApplicationUI }) {
  const technical = app.values.technical;
  const choices = licenceCategoriesFor(app.values.posts ?? []);
  const categories = choices.slice(0, -3).join(' / ');
  const training = !!technical?.qualification && technical.qualification !== 'None';
  const from = technical?.trainingFrom ?? '';
  const to = technical?.trainingTo ?? '';
  const local = new Date();
  const today = new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate())).toISOString().slice(0, 10);
  const dateError = trainingDateError(Date.parse(from), Date.parse(to), Date.parse(today));
  const duration = dateError ? null : trainingDuration(Date.parse(from), Date.parse(to));
  return <div>
    <h3>Technical Qualification <Required /></h3>
    <p className="hint">Your selected technical post(s) require: {categories}. Only those categories are offered below, plus Equivalent / Others / None.</p>
    <RadioLine app={app} path="technical.qualification" label="Technical Qualification" choices={choices.map((value) => ({
      value, label: value === 'ATC' ? 'ATC Course Qualified' : value,
    }))} />
    <p className="muted">If you select <b>None</b>, your application will still be accepted — but you will be automatically rejected for the examination test.</p>
    {training && <div>
      <PostInput app={app} path="technical.trainingInstitute" label="Name of training institute" placeholder="Name of the training institute" required />
      <PostInput app={app} path="technical.supervisor" label="Name of supervisor" required />
      <FileField app={app} path="technical.certificate" label="Technical qualification certificate" required />
      <div className="row2">
        <PostInput app={app} path="technical.trainingFrom" label="From" type="date" max={to && to < today ? to : today}
          aria-describedby="techTrainingDuration" required />
        <PostInput app={app} path="technical.trainingTo" label="To" type="date" min={from || undefined}
          aria-describedby="techTrainingDuration" required />
      </div>
      <p className="muted" id="techTrainingDuration" aria-live="polite">
        {dateError === 'future-start' ? 'Enter a From date of today or earlier.' :
          dateError === 'date-order' ? 'Enter a To date on or after the From date.' : duration && 'Duration: ' + duration}
      </p>
    </div>}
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
