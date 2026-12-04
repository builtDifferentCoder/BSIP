import type { EligibilityConfig } from '../config';
import { postFor, postKeys, type PostKey } from '../data/posts';
import type { DraftValues } from '../schema/draft';
import { cnicFormat, mobileFormat } from '../schema/common';
import { composePermanentAddress } from './address';
import { ageParts, ageText } from './age';
import { licenceDateIssues, licenceMismatchMessages, otherQualificationValue, visibleBlocks } from './derive';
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
  values: DraftValues, posts: readonly PostKey[], config: EligibilityConfig, checks: Checks,
) {
  const { licences = [], none, pcaa } = values.technical ?? {};
  if (none) {
    checks.warn('technical.none',
      "You selected 'None' for technical qualification — your application will be accepted, but you will be automatically rejected for the examination test (as per the specification).");
    return;
  }
  if (!licences.length) {
    checks.require(false, 'technical.licences', 'Technical qualification (Step 3)');
    return;
  }
  for (const message of licenceMismatchMessages(posts, licences.map(({ category }) => category))) {
    checks.fail('technical.licences', message);
  }
  licences.forEach((licence, index) => {
    const path = 'technical.licences.' + index;
    checks.require(licence.institute, path + '.institute', 'Name of training institute (Step 3)');
    checks.require(licence.supervisor, path + '.supervisor', 'Name of supervisor (Step 3)');
    checks.require(licence.certificate, path + '.certificate', 'Technical qualification certificate (Step 3)');
    checks.require(licence.from, path + '.from', 'Training from date (Step 3)');
    checks.require(licence.to, path + '.to', 'Training to date (Step 3)');
    if (licence.category === 'Equivalent' || licence.category === 'Others') {
      checks.require(licence.speciality, path + '.speciality', 'Please specify (speciality in aircraft maintenance)');
    }
    for (const { field, message } of licenceDateIssues(licence.from, licence.to, values.personal?.dateOfBirth, config.today)) {
      checks.fail(path + '.' + field, message);
    }
  });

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
  checkPersonal(values.personal, config, checks);
  checkQualification(values, posts, checks);
  for (const [index, row] of (values.academics?.length ? values.academics : [{}]).entries()) {
    if (index > 0 && !row.level) continue;
    const path = 'academics.' + index;
    checks.require(row.obtained !== undefined, path + '.obtained', 'Obtained marks / CGPA');
    checks.require(row.total !== undefined, path + '.total', 'Total marks / CGPA');
    if (row.total !== undefined && row.total <= 0) checks.fail(path + '.total', 'Enter total marks / CGPA greater than zero.');
    if (row.obtained !== undefined && row.total !== undefined && row.obtained > row.total) {
      checks.fail(path + '.obtained', 'Obtained marks / CGPA cannot be more than the total');
    }
  }
  const visible = visibleBlocks(posts);
  if (visible.technical) {
    checkTechnicalQualification(values, posts, config, checks);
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
  checks.require(values.testCenter, 'testCenter', 'Preferred test centre (Step 2)');

  if (incomplete.length) return result('incomplete');
  if (fails.length) return result('not_eligible');
  return result(warnings.length ? 'eligible_with_warnings' : 'eligible');
}
