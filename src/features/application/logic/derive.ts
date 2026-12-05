import { officeBase, officeIT, officeOther } from '../data/office';
import { postFor, postKeys, type PostKey } from '../data/posts';

export const otherQualification = 'Others — specify';
export const otherQualificationValue = 'others';
export const licenceCategories = ['B1', 'B2', 'ATC'] as const;
export type LicenceCategory = typeof licenceCategories[number];
export type TechnicalQualification = LicenceCategory | 'None';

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

export const technicalQualifications = ['B1', 'B2', 'B1/B2', 'Equivalent/Military', 'Others', 'None'] as const;
export type TechnicalQualificationChoice = typeof technicalQualifications[number];

export function needsLicenceSpeciality(choice: unknown) {
  return choice === 'Equivalent/Military' || choice === 'Others';
}

export function selectedLicenceCategories(posts: readonly PostKey[]) {
  return [...new Set(inCatalogueOrder(posts).flatMap(({ licCat }) => licCat ? [licCat] : []))];
}

export function licenceMismatchMessages(posts: readonly PostKey[], qualification: TechnicalQualificationChoice) {
  if (qualification === 'None' || needsLicenceSpeciality(qualification)) return [];
  return inCatalogueOrder(posts).flatMap(({ label, licCat }) => {
    if (!licCat || licCat === 'ATC' || licCat === 'B1/B2' || qualification === 'B1/B2' || qualification === licCat) return [];
    return [`The post ${label} requires a ${licCat} licence (yours: ${qualification}).`];
  });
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

export function totalFee(selected: readonly PostKey[], feePerPost: number) {
  return new Set(selected).size * feePerPost;
}
