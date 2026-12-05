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

export function requiredLicenceBlocks(posts: readonly PostKey[]) {
  return licenceBlocksForCategories(inCatalogueOrder(posts).map(({ licCat }) => licCat), licenceCategories);
}

export function licenceBlocksForCategories(categories: readonly (LicenceCategory | 'B1/B2' | undefined)[], available: readonly LicenceCategory[]) {
  const required = available.filter((category) => categories.includes(category));
  const either = categories.includes('B1/B2') && !required.includes('B1') && !required.includes('B2');
  const shown = available.filter((category) => required.includes(category) || (either && category !== 'ATC'));
  return { required, shown, either };
}

export const licenceFields = {
  institute: 'Name of training institute (Step 3)',
  supervisor: 'Name of supervisor (Step 3)',
  certificate: 'Technical qualification certificate (Step 3)',
  from: 'Training from date (Step 3)',
  to: 'Training to date (Step 3)',
} as const;

export type LicenceDetails = Partial<Record<keyof typeof licenceFields, unknown>>;
const licenceFieldNames = Object.keys(licenceFields) as Array<keyof typeof licenceFields>;

function hasLicenceValue(value: unknown) {
  return typeof value === 'string' ? !!value.trim() : !!value;
}

export function licenceHasDetails(licence: LicenceDetails) {
  return licenceFieldNames.some((field) => hasLicenceValue(licence[field]));
}

export function missingLicenceFields(licence: LicenceDetails) {
  return licenceFieldNames.filter((field) => !hasLicenceValue(licence[field]));
}

export function licenceDateIssues(from: string | undefined, to: string | undefined, birth: string | undefined, today: string) {
  const issues: { field: 'from' | 'to'; message: string }[] = [];
  if (from && birth && from <= birth) issues.push({ field: 'from', message: 'Training from date must be after the date of birth.' });
  if (from && from > today) issues.push({ field: 'from', message: 'Training from date must be today or earlier (Step 3).' });
  if (to && to > today) issues.push({ field: 'to', message: 'Training to date must be today or earlier (Step 3).' });
  if (from && to && to < from) issues.push({ field: 'to', message: 'Training to date must be on or after the from date (Step 3).' });
  return issues;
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
