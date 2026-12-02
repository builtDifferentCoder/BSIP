import { officeBase, officeIT, officeOther } from '../data/office';
import { postFor, postKeys, type PostKey } from '../data/posts';
import { blockedPostLicence } from '../post-licences';

export const otherQualification = 'Others — specify';
export const otherQualificationValue = 'others';
export const technicalChoices = ['B1', 'B2', 'ATC', 'Equivalent', 'Others', 'None'] as const;
export type TechnicalQualification = typeof technicalChoices[number];

function inCatalogueOrder(selected: readonly PostKey[]) {
  const keys = new Set(selected);
  return postKeys.filter((key) => keys.has(key)).map(postFor);
}

export function groupsFor(selected: readonly PostKey[]) {
  return [...new Set(inCatalogueOrder(selected).map((post) => post.group))];
}

export function qualificationOptionsFor(selected: readonly PostKey[]) {
  return [...new Set(inCatalogueOrder(selected).flatMap((post) => post.eduOptions))]
    .map((label) => ({ label, value: label === otherQualification ? otherQualificationValue : label }));
}

export const qualificationValues = [...new Set(qualificationOptionsFor(postKeys).map((option) => option.value))];

export function licenceCategoriesFor(selected: readonly PostKey[]): TechnicalQualification[] {
  const categories = new Set<TechnicalQualification>();
  for (const { licCat } of inCatalogueOrder(selected)) {
    if (licCat === 'B1/B2') {
      categories.add('B1');
      categories.add('B2');
    } else if (licCat) categories.add(licCat);
  }
  if (!groupsFor(selected).includes('tech')) return [];
  return [...categories, 'Equivalent', 'Others', 'None'];
}

export function hasPostLicenceConflict(selected: readonly PostKey[]) {
  return blockedPostLicence(selected.map((key) => postFor(key).licCat)) === 'conflict';
}

export function licenceMismatchMessages(selected: readonly PostKey[], qualification: TechnicalQualification) {
  if (qualification === 'Equivalent' || qualification === 'Others' || qualification === 'None') return [];
  const failures: string[] = [];
  for (const { label, licCat } of inCatalogueOrder(selected)) {
    if (!licCat) continue;
    const matches = licCat === 'B1/B2' ? qualification === 'B1' || qualification === 'B2' : qualification === licCat;
    if (!matches) failures.push(`The post ${label} requires a ${licCat} licence (yours: ${qualification}).`);
  }
  return failures;
}

export function visibleBlocks(selected: readonly PostKey[]) {
  const groups = new Set(groupsFor(selected));
  const technical = groups.has('tech');
  const it = groups.has('it');
  return {
    technical,
    office: technical || it || groups.has('nontech'),
    driver: groups.has('driver'),
    experience: it || groups.has('nontech') || groups.has('medical') || groups.has('hf'),
    it,
  };
}

export function officeRowsFor(selected: readonly PostKey[]) {
  const visible = visibleBlocks(selected);
  return visible.office ? [...officeBase, ...(visible.it ? officeIT : []), ...officeOther] : [];
}

/** Display requirement. Only medical/HF enforce the Card 4 certificate in eligibility. */
export function experienceRequired(selected: readonly PostKey[]) {
  return selected.some((key) => postFor(key).exp > 0);
}

export function totalFee(selected: readonly PostKey[], feePerPost: number) {
  return new Set(selected).size * feePerPost;
}
