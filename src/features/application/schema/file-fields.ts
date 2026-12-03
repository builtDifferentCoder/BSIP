import { officeRowsFor, visibleBlocks } from '../logic/derive';
import type { DraftValues } from './draft';

export type ApplicationFilePath =
  | 'personal.photo' | 'personal.cnicFront' | 'personal.cnicBack' | 'personal.domicileScan'
  | 'documents.degrees' | 'documents.experience' | `academics.${number}.certificate`
  | 'technical.certificate' | 'technical.pcaa.photo' | 'technical.pcaa.validUptoPhoto'
  | `techExperience.orgs.${number}.certificate` | 'atc.certificate'
  | `investigationExperience.${number}.certificate` | `courses.${number}.certificate`
  | `office.${number}.certificate` | 'driving.front' | 'driving.back';

const single = /^(?:personal\.(?:photo|cnicFront|cnicBack|domicileScan)|academics\.(?:0|[1-9]\d?)\.certificate|technical\.(?:certificate|pcaa\.(?:photo|validUptoPhoto))|techExperience\.orgs\.[0-3]\.certificate|atc\.certificate|investigationExperience\.[0-2]\.certificate|courses\.[0-8]\.certificate|office\.[0-9]\.certificate|driving\.(?:front|back))$/;

export function isMultipleApplicationFile(path: string): path is 'documents.degrees' | 'documents.experience' {
  return path === 'documents.degrees' || path === 'documents.experience';
}

export function isApplicationFilePath(path: string): path is ApplicationFilePath {
  return isMultipleApplicationFile(path) || single.test(path);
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
    return visible.technical && !!technical?.qualification && technical.qualification !== 'None';
  }
  if (['techExperience', 'atc', 'investigationExperience', 'courses'].includes(group)) return visible.technical;
  return true;
}
