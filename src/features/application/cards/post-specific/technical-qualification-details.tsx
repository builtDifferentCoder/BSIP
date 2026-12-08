import { qualificationInstituteLabel } from '../../data/technical-qualifications';
import type { readTechnicalQualification } from '../../schema/licence-drafts';
import { fileMovingMessage } from '../../schema/file-ref';

export function TechnicalQualificationDetails({ technical, certificate }: {
  technical: ReturnType<typeof readTechnicalQualification>;
  certificate?: { filename: string; url?: string; storageLegacy?: boolean };
}) {
  if (!technical) return null;
  return <>
    <div><dt><b>Technical qualification</b></dt><dd>{technical.qualification}</dd></div>
    {technical.speciality && <div><dt><b>Speciality</b></dt><dd>{technical.speciality}</dd></div>}
    {technical.trainingInstitute && <div><dt><b>{qualificationInstituteLabel}</b></dt><dd>{technical.trainingInstitute}</dd></div>}
    {certificate && technical.qualification !== 'None' && <div>
      <dt><b>Technical qualification certificate</b></dt>
      <dd>{certificate.storageLegacy ? fileMovingMessage :
        certificate.url ? <a href={certificate.url} target="_blank" rel="noreferrer">{certificate.filename}</a> : certificate.filename}</dd>
    </div>}
  </>;
}
