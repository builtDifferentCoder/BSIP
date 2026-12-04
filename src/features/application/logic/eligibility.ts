import type { EligibilityConfig } from '../config';
import { postFor, postKeys, type PostKey } from '../data/posts';
import type { DraftValues } from '../schema/draft';
import { cnicFormat, mobileFormat } from '../schema/common';
import { trainingDateError } from '../training-duration';
import { composePermanentAddress } from './address';
import { ageParts, ageText } from './age';
import { hasPostLicenceConflict, licenceMismatchMessages, otherQualificationValue, visibleBlocks } from './derive';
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
  checks.require(personal?.cnic, 'personal.cnic', 'CNIC number');
  if (personal?.cnic && !cnicFormat.test(personal.cnic)) {
    checks.fail('personal.cnic', 'CNIC must be exactly 13 digits (no dashes).');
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
  checks.require(personal?.domicile, 'personal.domicile', 'Domicile');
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
  technical: DraftValues['technical'], posts: readonly PostKey[], config: EligibilityConfig, checks: Checks,
) {
  if (!technical?.qualification) {
    checks.require(false, 'technical.qualification', 'Technical qualification (Step 3)');
    return;
  }

  const { qualification, pcaa } = technical;
  if (qualification === 'None') {
    checks.warn('technical.qualification',
      "You selected 'None' for technical qualification — your application will be accepted, but you will be automatically rejected for the examination test (as per the specification).");
    return;
  }

  for (const message of licenceMismatchMessages(posts, qualification)) {
    checks.fail('technical.qualification', message);
  }
  checks.require(technical.trainingInstitute, 'technical.trainingInstitute', 'Name of training institute (Step 3)');
  checks.require(technical.supervisor, 'technical.supervisor', 'Name of supervisor (Step 3)');
  checks.require(technical.certificate, 'technical.certificate', 'Technical qualification certificate (Step 3)');
  checks.require(technical.trainingFrom, 'technical.trainingFrom', 'Training from date (Step 3)');
  checks.require(technical.trainingTo, 'technical.trainingTo', 'Training to date (Step 3)');
  const dateError = trainingDateError(Date.parse(technical.trainingFrom ?? ''),
    Date.parse(technical.trainingTo ?? ''), Date.parse(config.today));
  if (dateError === 'future-start') checks.fail('technical.trainingFrom', 'Training from date must be today or earlier (Step 3).');
  if (dateError === 'date-order') checks.fail('technical.trainingTo', 'Training to date must be on or after the from date (Step 3).');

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
      checks.require(org.certificate, `techExperience.orgs.${index}.certificate`,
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

export function checkEligibility(values: DraftValues, config: EligibilityConfig): EligibilityResult {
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
    return result('incomplete');
  }
  if (hasPostLicenceConflict(posts)) {
    checks.fail('posts', 'B1-only and B2-only posts cannot be selected together. Untick all posts from one of those licence categories in Step 2.');
    return result('not_eligible');
  }

  checkPersonal(values.personal, config, checks);
  checkQualification(values, posts, checks);
  const visible = visibleBlocks(posts);
  if (visible.technical) {
    checkTechnicalQualification(values.technical, posts, config, checks);
    checkTechnicalExperience(values, checks);
  }
  if (visible.office) {
    values.office?.forEach((row, index) => {
      if (row.level !== 'Trained') return;
      checks.require(row.certificate, `office.${index}.certificate`,
        `Qualification certificate for ${row.name || 'a Trained software'} (Step 3)`);
    });
  }
  if (posts.some((key) => ['medical', 'hf'].includes(postFor(key).group))) {
    checks.require(totalExperience(values.experience) > 0, 'experience.0.years',
      'Experience details — add at least one job in the experience table (Step 3)');
    checks.require(values.documents?.experience?.length, 'documents.experience', 'Experience certificate (Step 4)');
  }
  if (visible.driver) {
    checks.require(values.driving?.licenceType, 'driving.licenceType', 'Driving licence type — LTV / HTV / Both (Step 3)');
    checks.require(values.driving?.front, 'driving.front', 'Driving licence — front side (Step 3)');
    checks.require(values.driving?.back, 'driving.back', 'Driving licence — back side (Step 3)');
  }
  checks.require(values.personal?.photo, 'personal.photo', 'Photograph (Step 1)');
  checks.require(values.documents?.degrees?.length, 'documents.degrees', 'Academic degrees / result cards (Step 4)');
  checks.require(values.academics?.[0]?.certificate, 'academics.0.certificate', 'Educational degree / certificate (Step 3)');
  checks.require(values.testCenter, 'testCenter', 'Preferred test centre (Step 2)');

  if (incomplete.length) return result('incomplete');
  if (fails.length) return result('not_eligible');
  return result(warnings.length ? 'eligible_with_warnings' : 'eligible');
}
