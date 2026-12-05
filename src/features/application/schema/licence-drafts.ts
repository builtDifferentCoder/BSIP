import { needsLicenceSpeciality, technicalQualifications } from '../logic/derive';
import { legacyLicenceCertificateIndex } from './file-fields';

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/** Convert existing draft values without accepting legacy payloads on write. */
export function recoverDraftLicences<T extends Record<string, unknown>>(values: T) {
  const technical = record(values.technical);
  const rows = Array.isArray(technical.licences) ? technical.licences.map(record) : [];
  const first = rows[0];
  const categories = rows.map(({ category }) => category);
  const storedChoice = technical.qualification ?? (technical.none === true ? 'None' :
    categories.includes('ATC') ? 'ATC' :
    categories.includes('B1') && categories.includes('B2') ? 'B1/B2' : first?.category);
  const qualification = storedChoice === 'Equivalent' ? 'Equivalent/Military' :
    storedChoice === 'ATC' ? 'Others' : technicalQualifications.find((choice) => choice === storedChoice);
  const migrated = { ...technical };
  for (const key of ['licences', 'none', 'qualification', 'speciality', 'trainingInstitute', 'certificate', 'supervisor', 'trainingFrom', 'trainingTo']) {
    delete migrated[key];
  }
  if (qualification) migrated.qualification = qualification;
  const institute = first ? first.institute : technical.trainingInstitute;
  if (institute) migrated.trainingInstitute = institute;
  if (needsLicenceSpeciality(qualification)) {
    const speciality = storedChoice === 'ATC' ? 'ATC' : first?.speciality ?? technical.speciality;
    if (speciality) migrated.speciality = speciality;
  }
  const certificate = first ? first.certificate : technical.certificate;
  if (qualification !== 'None' && certificate) migrated.certificate = certificate;
  const data = values.technical ? Object.assign({ ...values }, { technical: migrated }) : values;
  return { data, firstBlock: !!first, discardCertificate: qualification === 'None' };
}

export function recoveredLicenceFilePath(path: string, { firstBlock, discardCertificate }: ReturnType<typeof recoverDraftLicences>) {
  if (path === 'technical.certificate') return discardCertificate || firstBlock ? undefined : path;
  const index = legacyLicenceCertificateIndex(path);
  if (index === undefined) return path;
  if (firstBlock && !discardCertificate && index === 0) return 'technical.certificate';
}

export function readTechnicalQualification(value: unknown) {
  const technical = record(value);
  if (Array.isArray(technical.licences) || Object.hasOwn(technical, 'none')) return;
  const qualification = technical.qualification === 'B1/B2' ? technical.qualification :
    technicalQualifications.find((choice) => choice === technical.qualification);
  if (!qualification) return;
  return {
    qualification,
    speciality: needsLicenceSpeciality(qualification) && typeof technical.speciality === 'string' ? technical.speciality : undefined,
    trainingInstitute: typeof technical.trainingInstitute === 'string' ? technical.trainingInstitute : undefined,
  };
}
