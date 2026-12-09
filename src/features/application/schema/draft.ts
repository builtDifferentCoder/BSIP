import { z } from 'zod';
import { documentsPdfPolicy, type ApplicationConfig } from '../config';
import { quotas, legacyNmdQuota, religions, disabilityOptions } from '../data/quotas';
import { technicalQualificationCodes, militaryCodes, qualificationInstituteRequired } from '../data/technical-qualifications';
import { cities } from '../data/cities';
import { composePermanentAddress } from '../logic/address';
import { courses } from '../data/courses';
import { districts, districtOptions, provinces } from '../data/districts';
import { investigations, investigationExperience } from '../data/investigations';
import { officeSoftware } from '../data/office';
import { emailSchema } from './auth';
import { licenceStreams, requiresStreams, streamRequiredMessage } from '../data/post-streams';
import { postKeys } from '../data/posts';
import { qualificationLevels } from '../data/qualification-levels';
import { qualificationOptionsFor, qualificationValues, technicalQualifications } from '../logic/derive';
import { testCentreChoices } from '../test-centers';
import { entry, isoDate, mobileFormat, optionalEntry, optionalNumber } from './common';
import { cnicSchema } from './cnic';
import { MAX_FILES_PER_FIELD } from './file-fields';
import { fileRefSchema } from './file-ref';

const genders = ['Male', 'Female', 'Transgender'] as const;
const sectors = ['Civil', 'Military'] as const;
const drivingLicences = ['LTV', 'HTV', 'LTV & HTV'] as const;
const date = optionalEntry(isoDate);
const years = optionalNumber(z.number().min(0).max(100));
const months = optionalNumber(z.number().int().min(0).max(11));
const marks = optionalNumber(z.number().min(0).multipleOf(0.01, 'Enter up to two decimal places.'));
const company = entry(160);
const shortText = entry(80);

type DraftOptions = {
  allowIncompleteTechnical?: boolean;
  allowRetiredFields?: boolean;
  allowMissingStreams?: boolean;
};

export function draftSchema(config: ApplicationConfig, savedTestCentre?: string, options?: DraftOptions) {
  const file = (options?.allowRetiredFields ? fileRefSchema(config) : z.never()).optional();
  const year = optionalNumber(z.number().int().min(1980).max(config.recruitmentYear));
  const certificate = { certificate: file };
  const aircraft = z.strictObject({ type: company, years, months });
  const organisation = z.strictObject({
    name: company, sector: optionalEntry(z.enum(sectors)), aircraft: z.array(aircraft).max(100).optional(),
    certificate: (options?.allowRetiredFields ? z.array(fileRefSchema(config)).max(MAX_FILES_PER_FIELD) : z.never()).optional(),
  });
  const investigation = z.strictObject({
    name: optionalEntry(z.enum(investigationExperience)), institute: company, years, ...certificate,
  });
  const course = z.strictObject({
    name: optionalEntry(z.enum(courses)), ticked: z.boolean().optional(), other: company,
    institute: company, ...certificate,
  });

  return z.strictObject({
    personal: z.strictObject({
      fullName: company, fatherName: company, dateOfBirth: date,
      cnic: optionalEntry(cnicSchema),
      passportNumber: shortText,
      gender: optionalEntry(z.enum(genders)), religion: optionalEntry(z.enum(religions)),
      disability: optionalEntry(z.enum(disabilityOptions)), quota: optionalEntry(z.enum([...quotas, legacyNmdQuota])),
      mobile: optionalEntry(z.string().regex(mobileFormat, 'Mobile number must be 11 digits starting with 03.')),
      email: optionalEntry(emailSchema),
      photo: fileRefSchema(config, ['jpg', 'jpeg', 'png']).optional(),
      domicile: company,
      address: z.preprocess((input) => {
        if (input && typeof input === 'object' && 'sameAsPermanent' in input && input.sameAsPermanent === true) {
          return { ...input, temporaryAddress: undefined };
        }
        return input;
      }, z.strictObject({
        permanentAddress: entry(200), tehsil: company, city: entry(60), cityOther: entry(60),
        temporaryAddress: entry(300), sameAsPermanent: z.boolean().optional(),
        province: optionalEntry(z.enum(provinces)), district: optionalEntry(z.enum(districtOptions)),
        districtOther: company,
      })).optional(),
    }).optional(),
    posts: z.array(z.enum(postKeys)).min(1, 'Select at least one post.').max(postKeys.length).optional(),
    postLicenceStreams: z.partialRecord(z.enum(postKeys), z.array(z.enum(licenceStreams)).max(2)
      .refine((choices) => new Set(choices).size === choices.length, 'Select each stream only once.')).optional(),
    relevantQualification: optionalEntry(z.enum(qualificationValues)),
    relevantQualificationOther: company,
    academics: z.array(z.strictObject({
      level: optionalEntry(z.enum(qualificationLevels)), levelOther: company,
      institute: company, obtained: marks, total: marks,
    })).max(100).optional(),
    technical: z.strictObject({
      qualifications: z.array(z.strictObject({
        code: z.enum(technicalQualificationCodes), institute: z.string().trim().max(120).optional(),
        speciality: company, militarySpeciality: z.enum(militaryCodes).optional(),
      })).max(technicalQualificationCodes.length).optional(),
      qualification: (options?.allowRetiredFields ?
        z.enum([...technicalQualifications, 'B1/B2'] as const) : z.never()).optional(),
      speciality: (options?.allowRetiredFields ? company : z.never()).optional(),
      trainingInstitute: (options?.allowRetiredFields ? entry(120) : z.never()).optional(), ...certificate,
      pcaa: z.strictObject({
        holder: z.boolean().optional(), number: shortText, valid: z.boolean().optional(),
        photo: file, validUptoPhoto: file,
      }).optional(),
    }).optional(),
    techExperience: z.strictObject({ orgs: z.array(organisation).max(10).optional() }).optional(),
    atc: z.strictObject({
      sector: optionalEntry(z.enum(sectors)), institute: company, years, months, ...certificate,
    }).optional(),
    investigationExperience: z.array(investigation).max(investigationExperience.length).optional(),
    courses: z.array(course).max(courses.length).optional(),
    additionalInformation: z.array(z.strictObject({
      name: optionalEntry(z.enum(investigations)),
      count: optionalNumber(z.number().int().min(0).max(11)),
      rows: z.array(z.strictObject({ type: company, registrationNo: shortText })).max(100).optional(),
    })).max(investigations.length).optional(),
    office: z.array(z.strictObject({
      name: optionalEntry(z.enum(officeSoftware)), other: company,
      level: optionalEntry(z.enum(['Self', 'Trained'])), ...certificate,
    })).max(officeSoftware.length).optional(),
    driving: z.strictObject({ licenceType: optionalEntry(z.enum(drivingLicences)), front: file, back: file }).optional(),
    experience: z.array(z.strictObject({
      organisation: company, designation: company, from: year, to: year, years,
    })).max(100).optional(),
    documents: z.strictObject({
      bundle: fileRefSchema(documentsPdfPolicy(config), ['pdf']).optional(),
      experience: (options?.allowRetiredFields ? z.array(fileRefSchema(config)).max(MAX_FILES_PER_FIELD) : z.never()).optional(),
    }).optional(),
    testCenter: optionalEntry(z.enum(testCentreChoices(savedTestCentre))),
    declarationAccepted: z.boolean().optional(),
  }).superRefine((values, ctx) => {
    const issue = (path: Array<string | number>, message: string) => ctx.addIssue({ code: 'custom', path, message });
    const address = values.personal?.address;
    if (address?.city && address.city !== 'Other' &&
        (!address.province || !cities[address.province].includes(address.city))) {
      issue(['personal', 'address', 'city'], 'Select a city from the chosen province.');
    }
    if (address?.sameAsPermanent && composePermanentAddress(address).length > 300) {
      issue(['personal', 'address', 'temporaryAddress'], 'Enter at most 300 characters.');
    }
    if (address?.province && address.district && address.district !== 'Other') {
      const validDistricts: readonly string[] = districts[address.province];
      if (!validDistricts.includes(address.district)) {
        issue(['personal', 'address', 'district'], 'Select a district from the chosen province.');
      }
    }
    values.academics?.forEach((row, index) => {
      if ((index === 0 || row.level) && row.total !== undefined && row.total <= 0) {
        issue(['academics', index, 'total'], 'Enter total marks / CGPA greater than zero.');
      }
      if (row.obtained !== undefined && row.total !== undefined && row.obtained > row.total) {
        issue(['academics', index, 'obtained'], 'Obtained marks / CGPA cannot be more than the total');
      }
    });

    const posts = values.posts ?? [];
    for (const key of postKeys) {
      const streams = values.postLicenceStreams?.[key];
      const applicable = requiresStreams(key) && posts.includes(key);
      if (streams && !applicable) issue(['postLicenceStreams', key], 'Streams are only allowed for selected B1/B2 posts.');
      if (applicable && !streams?.length && !options?.allowMissingStreams) {
        issue(['postLicenceStreams', key], streamRequiredMessage(key));
      }
    }
    if (new Set(posts).size !== posts.length) issue(['posts'], 'Select each post only once.');
    if (posts.length && values.relevantQualification &&
        !qualificationOptionsFor(posts).some((option) => option.value === values.relevantQualification)) {
      issue(['relevantQualification'], 'Select a qualification offered for the selected posts.');
    }
    const technical = values.technical;
    const rows = technical?.qualifications;
    if (rows && !rows.length && !options?.allowIncompleteTechnical) {
      issue(['technical', 'qualifications'], 'Select at least one technical qualification.');
    }
    if (rows && rows.length > 1 && rows.some(({ code }) => code === 'NONE')) {
      issue(['technical', 'qualifications'], 'None cannot be selected with another technical qualification.');
    }
    const codes = new Set<string>();
    rows?.forEach((row, index) => {
      const path = ['technical', 'qualifications', index];
      if (codes.has(row.code)) issue([...path, 'code'], 'Select each technical qualification only once.');
      codes.add(row.code);
      if (row.code === 'NONE' && row.institute !== undefined) {
        issue([...path, 'institute'], 'None does not have an organization / institute.');
      } else if (row.code !== 'NONE' && !options?.allowIncompleteTechnical && !row.institute) {
        issue([...path, 'institute'], qualificationInstituteRequired);
      }
      if (row.code === 'EQUIVALENT' ? !row.speciality && !options?.allowIncompleteTechnical : !!row.speciality) {
        issue([...path, 'speciality'], row.code === 'EQUIVALENT' ?
          'Please specify (speciality in aircraft maintenance)' : 'Speciality only applies to Equivalent/Others.');
      }
      if (row.code === 'MILITARY' ? !row.militarySpeciality && !options?.allowIncompleteTechnical : !!row.militarySpeciality) {
        issue([...path, 'militarySpeciality'], row.code === 'MILITARY' ?
          'Select the military speciality.' : 'Military speciality only applies to Military.');
      }
    });

    const rowGroups = ['investigationExperience', 'courses', 'additionalInformation', 'office'] as const;
    for (const group of rowGroups) {
      const names = new Set<string>();
      values[group]?.forEach(({ name }, index) => {
        if (!name) return;
        if (names.has(name)) issue([group, index, 'name'], 'Enter details for this option only once.');
        names.add(name);
      });
    }
  }).transform((values) => {
    const address = values.personal?.address;
    if (address?.sameAsPermanent) address.temporaryAddress = composePermanentAddress(address) || undefined;
    if (address?.temporaryAddress) address.sameAsPermanent ??= false;
    return values;
  });
}

export type DraftValues = z.output<ReturnType<typeof draftSchema>>;
