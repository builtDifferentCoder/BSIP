import type { EligibilityConfig } from '../config';
import { isDomicile } from '../data/domiciles';
import { requiresStreams, streamRequiredMessage, streamsFor } from '../data/post-streams';
import { emailSchema } from '../schema/auth';
import { postFor, postKeys, type PostKey } from '../data/posts';
import type { DraftValues } from '../schema/draft';
import { mobileFormat } from '../schema/common';
import { composePermanentAddress } from './address';
import { ageParts, ageText } from './age';
import { licenceMismatchMessages, needsLicenceSpeciality, otherQualificationValue, visibleBlocks } from './derive';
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

function checkPersonal(personal: DraftValues['personal'], config: EligibilityConfig, checks: Checks) {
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

function checkTechnicalQualification(
  values: DraftValues, posts: readonly PostKey[], checks: Checks, legacy: boolean,
) {
  const { qualification, speciality, certificate, pcaa } = values.technical ?? {};
  checks.require(qualification, 'technical.qualification', 'Technical qualification (Step 3)');
  if (qualification === 'None') {
    checks.warn('technical.qualification',
      "You selected 'None' for technical qualification — your application will be accepted, but you will be automatically rejected for the examination test (as per the specification).");
  } else if (qualification) {
    if (needsLicenceSpeciality(qualification)) {
      checks.require(speciality, 'technical.speciality', 'Please specify (speciality in aircraft maintenance)');
    }
    checks.require(certificate, 'technical.certificate', 'Technical qualification certificate (Step 3)');
    for (const message of licenceMismatchMessages(posts, qualification, values.postLicenceStreams, legacy)) checks.fail('technical.qualification', message);
  }

  if (pcaa?.holder) {
    checks.require(pcaa.number, 'technical.pcaa.number', 'PCAA licence number (Step 3)');
    if (!pcaa.valid) checks.fail('technical.pcaa.valid', 'Your B1 / B2 / ATC licence must be valid and PCAA-certified.');
    else {
      checks.require(pcaa.photo, 'technical.pcaa.photo', 'Licence photograph (Step 3)');
      checks.require(pcaa.validUptoPhoto, 'technical.pcaa.validUptoPhoto', 'Valid-upto photograph (Step 3)');
    }
  }
}

function checkTechnicalExperience(values: DraftValues, checks: Checks) {
  const organisations = values.techExperience?.orgs ?? [];
  organisations.forEach((org, index) => {
    if (org.name) {
      checks.require(org.certificate?.length, `techExperience.orgs.${index}.certificate`,
        `Experience certificate for ${org.name} (Step 3 — letterhead, signed by Head of HR)`);
    }
  });
  checks.require(organisations.some((org) => org.name), 'techExperience.orgs.0.name',
    'Technical experience — add at least one organisation (Step 3)');
  values.investigationExperience?.forEach((row, index) => {
    if ((row.years ?? 0) > 0) {
      checks.require(row.certificate, `investigationExperience.${index}.certificate`,
        'Experience certificate for an investigation experience entry (Step 3)');
    }
  });
  if (values.atc?.sector || values.atc?.institute) {
    checks.require(values.atc.certificate, 'atc.certificate', 'ATC qualification certificate (Step 3)');
  }
  values.courses?.forEach((course, index) => {
    if (!course.ticked) return;
    const path = `courses.${index}`;
    checks.require(course.name, `${path}.name`, 'Select an investigation course (Step 3)');
    if (course.name?.startsWith('Other')) {
      checks.require(course.other, `${path}.other`, "Please specify the 'Other' investigation course (Step 3)");
    }
    if (course.name) {
      checks.require(course.certificate, `${path}.certificate`, `Qualification certificate for the course: ${course.name} (Step 3)`);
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
  checkPersonal(values.personal, config, checks);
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
  if (visible.technical) {
    checkTechnicalQualification(values, posts, checks, legacy);
    checkTechnicalExperience(values, checks);
  }
  if (posts.some((key) => ['medical', 'hf'].includes(postFor(key).group))) {
    checks.require(totalExperience(values.experience) > 0, 'experience.0.years',
      'Experience details — add at least one job in the experience table (Step 3)');
  }
  if (visible.driver) {
    checks.require(values.driving?.licenceType, 'driving.licenceType', 'Driving licence type — LTV / HTV / Both (Step 3)');
    checks.require(values.driving?.front, 'driving.front', 'Driving licence — front side (Step 3)');
    checks.require(values.driving?.back, 'driving.back', 'Driving licence — back side (Step 3)');
  }
  checks.require(values.personal?.photo, 'personal.photo', 'Photograph (Step 1)');
  checks.require(values.testCenter, 'testCenter', 'Preferred test centre (Step 2)');

  if (incomplete.length) return result('incomplete');
  if (fails.length) return result('not_eligible');
  return result(warnings.length ? 'eligible_with_warnings' : 'eligible');
}
