import { postFor, type PostKey } from './posts';
import { requiresStreams, streamsFor, type PostLicenceStreams } from './post-streams';

export const technicalQualificationLabels = {
  B1: 'B1', B2: 'B2', ATS: 'ATS', MED: 'Med', HF: 'HF', MILITARY: 'Military',
  EQUIVALENT: 'Equivalent/Others', NONTECH: 'Non-technical (Assistant, Steno, UDC, IT, Driver)', NONE: 'None',
} as const;
export const technicalQualificationCodes = ['B1', 'B2', 'ATS', 'MED', 'HF', 'MILITARY', 'EQUIVALENT', 'NONTECH', 'NONE'] as const;
export const militarySpecialities = [
  { value: 'B1', label: 'B1 = Airframe/Engine' },
  { value: 'B2', label: 'B2 = Avionics Air/Electric/Airborne Radar/Airborne Radio' },
  { value: 'ATS', label: 'ATC = Ground Radar / Ground Radio' },
] as const;
export const noQualificationWarning = 'If you select None, your application will still be accepted — but you will be automatically rejected for the examination test.';
export const qualificationInstituteLabel = 'Organization / Institute';
export const qualificationInstituteRequired = 'Enter the organization / institute.';
export const licenceLabels = {
  pcaa: 'Licence',
  holder: 'I am a licence holder',
  valid: 'My licence is valid & certified',
} as const;

export const militaryCodes = ['B1', 'B2', 'ATS'] as const;
export type QualificationCode = typeof technicalQualificationCodes[number];
export type Qualification = {
  code: QualificationCode;
  institute?: string;
  speciality?: string;
  militarySpeciality?: typeof militaryCodes[number];
};

export function postQualificationCategories(key: PostKey, streams?: PostLicenceStreams): QualificationCode[] {
  if (requiresStreams(key)) return streamsFor(key, streams);
  const { licCat, group } = postFor(key);
  if (licCat === 'B1' || licCat === 'B2') return [licCat];
  if (licCat === 'ATC') return ['ATS'];
  if (group === 'medical') return ['MED'];
  if (group === 'hf') return ['HF'];
  return ['NONTECH'];
}

export function meetsQualification(category: QualificationCode, qualification: Qualification) {
  if (qualification.code === category) return true;
  if (category !== 'B1' && category !== 'B2' && category !== 'ATS') return false;
  return qualification.code === 'EQUIVALENT' ||
    (qualification.code === 'MILITARY' && qualification.militarySpeciality === category);
}

export function qualificationCategoryLabel(code: QualificationCode) {
  return code === 'NONTECH' ? 'Non-technical' : technicalQualificationLabels[code];
}
