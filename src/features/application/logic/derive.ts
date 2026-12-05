import { requiresStreams, streamsFor, type PostLicenceStreams } from '../data/post-streams';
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

export const technicalQualifications = ['B1', 'B2', 'Equivalent/Military', 'Others', 'None'] as const;
export type TechnicalQualificationChoice = typeof technicalQualifications[number];

export function needsLicenceSpeciality(choice: unknown) {
  return choice === 'Equivalent/Military' || choice === 'Others';
}

function licenceRequirement(post: PostKey, streams?: PostLicenceStreams) {
  return requiresStreams(post) ? streamsFor(post, streams).join(' or ') || 'B1/B2' : postFor(post).licCat;
}

export function selectedLicenceCategories(posts: readonly PostKey[], streams?: PostLicenceStreams) {
  const selected = new Set(posts);
  return [...new Set(postKeys.filter((post) => selected.has(post)).map((post) => licenceRequirement(post, streams)).filter(Boolean))];
}

export function licenceMismatchMessages(posts: readonly PostKey[], qualification: TechnicalQualificationChoice | 'B1/B2',
  streams?: PostLicenceStreams, legacy = false) {
  if (qualification === 'None' || needsLicenceSpeciality(qualification) || (legacy && qualification === 'B1/B2')) return [];
  const selected = new Set(posts);
  return postKeys.filter((key) => selected.has(key)).flatMap((key) => {
    const { label, licCat } = postFor(key);
    if (!licCat || licCat === 'ATC' || qualification === licCat) return [];
    const choices = streamsFor(key, streams);
    if (requiresStreams(key) && (choices.some((choice) => choice === qualification) || (legacy && !choices.length))) return [];
    const required = licenceRequirement(key, streams);
    return [`The post ${label} requires a ${required} licence (yours: ${qualification}).`];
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
