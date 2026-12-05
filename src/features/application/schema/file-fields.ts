import { officeRowsFor, visibleBlocks } from '../logic/derive';
import { fileRefShape } from './file-ref';
import type { DraftValues } from './draft';

export type ApplicationFilePath =
  | 'personal.photo'
  | 'documents.experience'
  | 'technical.certificate' | 'technical.pcaa.photo' | 'technical.pcaa.validUptoPhoto'
  | `techExperience.orgs.${number}.certificate` | 'atc.certificate'
  | `investigationExperience.${number}.certificate` | `courses.${number}.certificate`
  | `office.${number}.certificate` | 'driving.front' | 'driving.back';

export const MAX_FILES_PER_FIELD = 100;

const single = /^(?:personal\.photo|technical\.(?:certificate|pcaa\.(?:photo|validUptoPhoto))|atc\.certificate|investigationExperience\.[0-2]\.certificate|courses\.[0-8]\.certificate|office\.[0-9]\.certificate|driving\.(?:front|back))$/;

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

export function recoverOrganisationFiles(values: DraftValues): DraftValues {
  const orgs = values.techExperience?.orgs;
  if (!orgs) return values;
  // Earlier local backups stored a single reference per organisation.
  return { ...values, techExperience: { ...values.techExperience, orgs: orgs.map((org) => {
    if (!org.certificate || Array.isArray(org.certificate)) return org;
    const file = fileRefShape.safeParse(org.certificate).data;
    return { ...org, certificate: file ? [file] : undefined };
  }) } };
}

export function isActiveApplicationFile(path: ApplicationFilePath, values: DraftValues) {
  const posts = values.posts ?? [];
  const visible = visibleBlocks(posts);
  const [group, index] = path.split('.');
  if (group === 'driving') return visible.driver;
  if (group === 'office') {
    const name = values.office?.[Number(index)]?.name;
    return !!name && officeRowsFor(posts).includes(name);
  }
  if (group === 'technical') {
    const technical = values.technical;
    if (index === 'pcaa') return visible.technical && !!technical?.pcaa?.holder && !!technical.pcaa.valid;
    return path === 'technical.certificate' && visible.technical && technical?.qualification !== 'None';
  }
  if (['techExperience', 'atc', 'investigationExperience', 'courses'].includes(group)) return visible.technical;
  return true;
}


export function isRetiredApplicationFilePath(path: string) {
  const normalized = path.replace(/\[(\d+)\]/g, '.$1');
  return /^(?:personal\.(?:cnicFront|cnicBack|domicileScan)|documents\.degrees|academics\.\d+\.certificate)$/.test(normalized);
}
