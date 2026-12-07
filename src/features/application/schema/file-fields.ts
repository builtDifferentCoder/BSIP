export type ApplicationFilePath =
  | 'personal.photo'
  | 'documents.bundle' | 'documents.experience'
  | 'technical.certificate' | 'technical.pcaa.photo' | 'technical.pcaa.validUptoPhoto'
  | `techExperience.orgs.${number}.certificate` | 'atc.certificate'
  | `investigationExperience.${number}.certificate` | `courses.${number}.certificate`
  | `office.${number}.certificate` | 'driving.front' | 'driving.back';

export const MAX_FILES_PER_FIELD = 100;

const single = /^(?:personal\.photo|documents\.bundle|technical\.(?:certificate|pcaa\.(?:photo|validUptoPhoto))|atc\.certificate|investigationExperience\.[0-2]\.certificate|courses\.[0-8]\.certificate|office\.[0-9]\.certificate|driving\.(?:front|back))$/;

export function legacyLicenceCertificateIndex(path: string) {
  const match = /^technical\.licences(?:\.([0-4])|\[([0-4])\])\.certificate$/.exec(path);
  return match ? Number(match[1] ?? match[2]) : undefined;
}

export function isMultipleApplicationFile(path: string) {
  return path === 'documents.experience' || /^techExperience\.orgs\.[0-3]\.certificate$/.test(path);
}

export function isApplicationFilePath(path: string): path is ApplicationFilePath {
  return isMultipleApplicationFile(path) || single.test(path);
}

export function isCurrentApplicationFile(path: string): path is 'personal.photo' | 'documents.bundle' {
  return path === 'personal.photo' || path === 'documents.bundle';
}

export function isRetiredApplicationFilePath(path: string) {
  const normalized = path.replace(/\[(\d+)\]/g, '.$1');
  return (isApplicationFilePath(normalized) && !isCurrentApplicationFile(normalized)) || legacyLicenceCertificateIndex(normalized) !== undefined ||
    /^(?:personal\.(?:cnicFront|cnicBack|domicileScan)|documents\.degrees|academics\.\d+\.certificate)$/.test(normalized);
}
