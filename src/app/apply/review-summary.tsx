import { licenceLabels, militarySpecialities, qualificationInstituteLabel, technicalQualificationLabels } from '@/features/application/data/technical-qualifications';
import type { MouseEvent, ReactNode } from 'react';
import { TechnicalQualificationDetails } from '@/features/application/cards/post-specific/technical-qualification-details';
import { readTechnicalQualification } from '@/features/application/schema/licence-drafts';
import { fileRefViewSchema } from '@/features/application/schema/file-ref';
import { postKeys } from '@/features/application/data/posts';
import { postLabel } from '@/features/application/data/post-streams';
import { formatCnic } from '@/features/application/schema/cnic';
import type { DraftValues } from '@/features/application/schema/draft';
import { activeSteps, applicationStepPath, stepFields, stepTitles, type ApplicationStep } from '@/features/application/steps';
import { testCentreLabel } from '@/features/application/test-centers';

const labels: Record<string, string> = {
  testCenter: 'Preferred test centre', posts: 'Posts', photo: 'Passport-size photograph', ...licenceLabels,
  fullName: 'Full name', fatherName: 'Father / husband name', dateOfBirth: 'Date of birth', cnic: 'CNIC number',
  mobile: 'Mobile number', tehsil: 'Tehsil / suburb', temporaryAddress: 'Temporary / current address',
  relevantQualification: 'Relevant qualification', relevantQualificationOther: 'Specified qualification',
  academics: 'Academic qualifications', obtained: 'Obtained marks / CGPA', total: 'Total marks / CGPA',
  techExperience: 'Technical experience', atc: 'ATC experience', office: 'MS Office',
  sameAsPermanent: 'Same as permanent address', cityOther: 'Specified city', districtOther: 'Specified district',
  experience: 'Experience', additionalInformation: 'Additional investigation information',
};

function labelFor(key: string) {
  return labels[key] ?? key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (letter) => letter.toUpperCase());
}

function summary(key: string, value: unknown): ReactNode {
  if (value == null || value === '') return null;
  if (key === 'code' && typeof value === 'string' && Object.hasOwn(technicalQualificationLabels, value)) {
    return technicalQualificationLabels[value as keyof typeof technicalQualificationLabels];
  }
  if (key === 'militarySpeciality') return militarySpecialities.find(({ value: code }) => code === value)?.label ?? String(value);
  if (key === 'cnic' && typeof value === 'string') return formatCnic(value);
  if (key === 'testCenter' && typeof value === 'string') return testCentreLabel(value);
  if (key === 'technical') {
    const technical = readTechnicalQualification(value);
    if (technical) {
      const file = fileRefViewSchema.safeParse((value as { certificate?: unknown }).certificate).data;
      return <dl>
        <TechnicalQualificationDetails technical={technical} certificate={file && {
          filename: file.originalFilename, url: file.viewUrl, storageLegacy: file.storageLegacy,
        }} />
        {(value as { pcaa?: unknown }).pcaa != null &&
          <div><dt><b>{licenceLabels.pcaa}</b></dt><dd>{summary('pcaa', (value as { pcaa?: unknown }).pcaa)}</dd></div>}
      </dl>;
    }
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    const entries = value.map((item) => summary('', item)).filter((item) => item !== null);
    return entries.length ? <ol>{entries.map((item, index) => <li key={index}>{item}</li>)}</ol> : null;
  }
  if (typeof value === 'object') {
    if ('originalFilename' in value && typeof value.originalFilename === 'string') return value.originalFilename;
    const entries = Object.entries(value).flatMap(([name, entry]) => {
      const content = summary(name, entry);
      return content === null ? [] : [[name, content] as const];
    });
    return entries.length ? <dl>{entries.map(([name, content]) => <div key={name}>
      <dt><b>{name === 'institute' && 'code' in value ? qualificationInstituteLabel : labelFor(name)}</b></dt><dd>{content}</dd>
    </div>)}</dl> : null;
  }
  return null;
}

export function ReviewSummary({ values, follow }: {
  values: DraftValues;
  follow: (event: MouseEvent<HTMLAnchorElement>, step: ApplicationStep) => void;
}) {
  return <>{activeSteps(values.posts ?? []).filter((step) => step !== 'review').map((step) => {
    const data = Object.fromEntries(stepFields[step].map((key) => [key, values[key]]));
    if (step === 'posts') {
      data.posts = values.posts?.filter((post) => postKeys.includes(post)).map((post) => postLabel(post, values.postLicenceStreams)).join(', ');
      delete data.postLicenceStreams;
    }
    const review = summary('', step === 'personal' ? values.personal : step === 'documents' ? values.documents : data);
    return <section key={step} className="reqbox">
      <h3>{stepTitles[step]}</h3>
      <a href={applicationStepPath(step)} aria-label={'Edit ' + stepTitles[step]} onClick={(event) => follow(event, step)}>Edit</a>
      {review ?? <p className="muted">{step === 'documents' ? 'No supporting documents attached.' : 'No answers entered.'}</p>}
    </section>;
  })}</>;
}
