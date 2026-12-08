import type { EligibilityConfig } from '../config';
import { isDomicile } from '../data/domiciles';
import { requiresStreams, streamRequiredMessage, streamsFor } from '../data/post-streams';
import { emailSchema } from '../schema/auth';
import { postFor, postKeys, type PostKey } from '../data/posts';
import type { DraftValues } from '../schema/draft';
import { mobileFormat } from '../schema/common';
import { composePermanentAddress } from './address';
import { ageParts, ageText } from './age';
import { otherQualificationValue, visibleBlocks } from './derive';
import { noQualificationWarning, qualificationInstituteRequired, meetsQualification, postQualificationCategories, qualificationCategoryLabel } from '../data/technical-qualifications';
import { totalExperience } from './experience';

export type EligibilityItem = { path: string; message: string };
export type EligibilityStatus = 'incomplete' | 'not_eligible' | 'eligible_with_warnings' | 'eligible';
export type EligibilityResult = {
  status: EligibilityStatus;
  incomplete: EligibilityItem[];
  fails: EligibilityItem[];
  warnings: EligibilityItem[];
};

type Checks = {
  require: (value: unknown, path: string, message: string) => void;
  fail: (path: string, message: string) => void;
  warn: (path: string, message: string) => void;
};

function checkPersonal(personal: DraftValues['personal'], config: EligibilityConfig, checks: Checks, legacy: boolean) {
  const address = personal?.address;
  checks.require(personal?.fullName, 'personal.fullName', 'Full name');
  checks.require(personal?.fatherName, 'personal.fatherName', 'Father / husband name');
  checks.require(personal?.dateOfBirth, 'personal.dateOfBirth', 'Date of birth');
  checks.require(personal?.email?.trim(), 'personal.email', 'Email');
  if (personal?.email?.trim() && !emailSchema.safeParse(personal.email).success) {
    checks.fail('personal.email', 'Enter a valid email address.');
  }
  checks.require(personal?.mobile, 'personal.mobile', 'Mobile number');
  if (personal?.mobile && !mobileFormat.test(personal.mobile)) {
    checks.fail('personal.mobile', 'Mobile number must be 11 digits starting with 03.');
  }
  checks.require(address?.permanentAddress, 'personal.address.permanentAddress', 'Permanent address');
  checks.require(address?.tehsil, 'personal.address.tehsil', 'Tehsil / suburb');
  checks.require(address?.city, 'personal.address.city', 'City');
  if (address?.city === 'Other') {
    checks.require(address.cityOther, 'personal.address.cityOther', 'Please specify your city');
  }
  checks.require(address?.sameAsPermanent ? composePermanentAddress(address) : address?.temporaryAddress,
    'personal.address.temporaryAddress', 'Temporary / current address');
  checks.require(address?.district, 'personal.address.district', 'District');
  if (address?.district === 'Other') {
    checks.require(address.districtOther, 'personal.address.districtOther', 'Please specify your district (Step 1 — Other)');
  }
  checks.require(isDomicile(personal?.domicile) ? personal?.domicile : '', 'personal.domicile',
    personal?.domicile ? 'Domicile — choose your domicile from the list' : 'Domicile');
  checks.require(address?.province, 'personal.address.province', 'Province');
  checks.require(personal?.gender, 'personal.gender', 'Gender');

  if (!legacy) {
    checks.require(personal?.religion, 'personal.religion', 'Religion');
    checks.require(personal?.disability, 'personal.disability', 'Disability');
    checks.require(personal?.quota, 'personal.quota', 'Quota');
  }

  const age = ageParts(personal?.dateOfBirth, config);
  if (age && (age.years < config.ageMin || age.years > config.ageMax)) {
    const reference = config.closingDate ? `closing date (${config.closingDate})` : 'today';
    checks.warn('personal.dateOfBirth',
      `Your age is outside the advertised ${config.ageMin}–${config.ageMax} years (yours: ${ageText(age)} as of ${reference}). ` +
      'Age relaxation is as per Government rules — this does not block your application; the department will decide on relaxation.');
  }
}

function checkQualification(values: DraftValues, posts: readonly PostKey[], checks: Checks) {
  const choice = values.relevantQualification;
  checks.require(choice, 'relevantQualification', 'Qualification relevant to the selected posts (Step 3)');
  if (!choice) return;
  if (choice === otherQualificationValue) {
    checks.require(values.relevantQualificationOther, 'relevantQualificationOther', 'Please specify your qualification (Step 3 — Others)');
    return;
  }
  for (const key of posts) {
    const post = postFor(key);
    if (!post.eduOptions.includes(choice)) {
      checks.fail('relevantQualification', `Your qualification does not match the required qualification for ${post.label} (${post.eduText}).`);
    }
  }
}

function checkTechnicalQualification(values: DraftValues, posts: readonly PostKey[], checks: Checks, legacy: boolean) {
  const { qualifications, pcaa } = values.technical ?? {};
  if (!legacy) checks.require(qualifications?.length, 'technical.qualifications', 'Select at least one technical qualification.');
  const none = qualifications?.some(({ code }) => code === 'NONE');
  if (none) checks.warn('technical.qualifications', noQualificationWarning);
  qualifications?.forEach((row, index) => {
    if (row.code === 'NONE') return;
    const path = 'technical.qualifications.' + index;
    checks.require(row.institute, path + '.institute', qualificationInstituteRequired);
    if (row.code === 'EQUIVALENT') checks.require(row.speciality, path + '.speciality', 'Please specify (speciality in aircraft maintenance)');
    if (row.code === 'MILITARY') checks.require(row.militarySpeciality, path + '.militarySpeciality', 'Select the military speciality.');
  });
  if (!none && qualifications?.length) for (const post of posts) {
    const categories = postQualificationCategories(post, values.postLicenceStreams);
    if (categories.length && !categories.some((category) => qualifications.some((row) => meetsQualification(category, row)))) {
      checks.fail('technical.qualifications', 'The post ' + postFor(post).label + ' requires the ' +
        categories.map(qualificationCategoryLabel).join(' or ') + ' qualification. Tick it under Technical Qualification in Step 3.');
    }
  }
  if (pcaa?.holder) {
    checks.require(pcaa.number, 'technical.pcaa.number', 'PCAA licence number (Step 3)');
    if (!pcaa.valid) checks.fail('technical.pcaa.valid', 'Your B1 / B2 / ATC licence must be valid and PCAA-certified.');
  }
}

function checkTechnicalExperience(values: DraftValues, checks: Checks) {
  checks.require(values.techExperience?.orgs?.some((org) => org.name), 'techExperience.orgs.0.name',
    'Technical experience — add at least one organisation (Step 3)');
  values.courses?.forEach((course, index) => {
    if (!course.ticked) return;
    const path = 'courses.' + index;
    checks.require(course.name, path + '.name', 'Select an investigation course (Step 3)');
    if (course.name?.startsWith('Other')) {
      checks.require(course.other, path + '.other', "Please specify the 'Other' investigation course (Step 3)");
    }
  });
}

export function checkEligibility(values: DraftValues, config: EligibilityConfig, checkPersonalWithoutPosts = false, legacy = false): EligibilityResult {
  const incomplete: EligibilityItem[] = [];
  const fails: EligibilityItem[] = [];
  const warnings: EligibilityItem[] = [];
  const checks: Checks = {
    require(value, path, message) {
      if (!(typeof value === 'string' ? value.trim() : value)) incomplete.push({ path, message });
    },
    fail(path, message) { fails.push({ path, message }); },
    warn(path, message) { warnings.push({ path, message }); },
  };
  const result = (status: EligibilityStatus) => ({ status, incomplete, fails, warnings });
  const selected = new Set(values.posts);
  const posts = postKeys.filter((key) => selected.has(key));
  if (!posts.length) {
    checks.require(false, 'posts', 'Tick one or more posts in Step 2 — the requirements and the check depend on them.');
    if (!checkPersonalWithoutPosts) return result('incomplete');
  }
  for (const post of posts) {
    if (!legacy && requiresStreams(post)) {
      checks.require(streamsFor(post, values.postLicenceStreams).length, 'postLicenceStreams.' + post, streamRequiredMessage(post));
    }
  }
  checkPersonal(values.personal, config, checks, legacy);
  checkQualification(values, posts, checks);
  for (const [index, row] of (values.academics?.length ? values.academics : [{}]).entries()) {
    if (index > 0 && !row.level) continue;
    const path = 'academics.' + index;
    if (index > 0 && row.level === 'Other') checks.require(row.levelOther, path + '.levelOther', 'Specify the qualification level.');
    checks.require(row.obtained !== undefined, path + '.obtained', 'Obtained marks / CGPA');
    checks.require(row.total !== undefined, path + '.total', 'Total marks / CGPA');
    if (row.total !== undefined && row.total <= 0) checks.fail(path + '.total', 'Enter total marks / CGPA greater than zero.');
    if (row.obtained !== undefined && row.total !== undefined && row.obtained > row.total) {
      checks.fail(path + '.obtained', 'Obtained marks / CGPA cannot be more than the total');
    }
  }
  const visible = visibleBlocks(posts);
  checkTechnicalQualification(values, posts, checks, legacy);
  if (visible.technical) {
    checkTechnicalExperience(values, checks);
  }
  if (posts.some((key) => ['medical', 'hf'].includes(postFor(key).group))) {
    checks.require(totalExperience(values.experience) > 0, 'experience.0.years',
      'Experience details — add at least one job in the experience table (Step 3)');
  }
  if (visible.driver) {
    checks.require(values.driving?.licenceType, 'driving.licenceType', 'Driving licence type — LTV / HTV / Both (Step 3)');
  }
  if (!legacy) checks.require(values.documents?.bundle, 'documents.bundle', 'All documents (single PDF)');
  checks.require(values.personal?.photo, 'personal.photo', 'Photograph (Step 1)');
  checks.require(values.testCenter, 'testCenter', 'Preferred test centre (Step 2)');

  if (incomplete.length) return result('incomplete');
  if (fails.length) return result('not_eligible');
  return result(warnings.length ? 'eligible_with_warnings' : 'eligible');
}
