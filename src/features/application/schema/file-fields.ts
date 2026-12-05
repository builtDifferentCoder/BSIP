import { officeRowsFor, requiredLicenceBlocks, visibleBlocks } from '../logic/derive';
import type { DraftValues } from './draft';

export type ApplicationFilePath =
  | 'personal.photo'
  | 'documents.experience'
  | `technical.licences.${number}.certificate` | 'technical.pcaa.photo' | 'technical.pcaa.validUptoPhoto'
  | `techExperience.orgs.${number}.certificate` | 'atc.certificate'
  | `investigationExperience.${number}.certificate` | `courses.${number}.certificate`
  | `office.${number}.certificate` | 'driving.front' | 'driving.back';

const single = /^(?:personal\.photo|technical\.(?:licences\.[0-4]\.certificate|pcaa\.(?:photo|validUptoPhoto))|techExperience\.orgs\.[0-3]\.certificate|atc\.certificate|investigationExperience\.[0-2]\.certificate|courses\.[0-8]\.certificate|office\.[0-9]\.certificate|driving\.(?:front|back))$/;

export function isMultipleApplicationFile(path: string): path is 'documents.experience' {
  return path === 'documents.experience';
}

export function isApplicationFilePath(path: string): path is ApplicationFilePath {
  return isMultipleApplicationFile(path) || single.test(path);
}

export function isActiveApplicationFile(path: ApplicationFilePath, values: DraftValues) {
  const posts = values.posts ?? [];
  const visible = visibleBlocks(posts);
  const [group, index, licenceIndex] = path.split('.');
  if (group === 'driving') return visible.driver;
  if (group === 'office') {
    const name = values.office?.[Number(index)]?.name;
    return !!name && officeRowsFor(posts).includes(name);
  }
  if (group === 'technical') {
    const technical = values.technical;
    if (index === 'pcaa') return visible.technical && !!technical?.pcaa?.holder && !!technical.pcaa.valid;
    const category = technical?.licences?.[Number(licenceIndex)]?.category;
    return !!category && requiredLicenceBlocks(posts).shown.includes(category);
  }
  if (['techExperience', 'atc', 'investigationExperience', 'courses'].includes(group)) return visible.technical;
  return true;
}


export function isRetiredApplicationFilePath(path: string) {
  const normalized = path.replace(/\[(\d+)\]/g, '.$1');
  return /^(?:personal\.(?:cnicFront|cnicBack|domicileScan)|documents\.degrees|academics\.\d+\.certificate)$/.test(normalized);
}
