import 'server-only';
import { eq, isNotNull, sql } from 'drizzle-orm';
import { csvCell, reportingCentre, reportPostLabels } from '@/features/admin/reports';
import type { ApplicationConfig } from '@/features/application/config';
import { postFor, postKeys } from '@/features/application/data/posts';
import { technicalQualificationLabels } from '@/features/application/data/technical-qualifications';
import { ageParts, ageText } from '@/features/application/logic/age';
import { otherQualificationValue } from '@/features/application/logic/derive';
import { totalExperience, totalInvestigationExperience, totalTechnicalExperience, yearsFromRange } from '@/features/application/logic/experience';
import { feeBreakdown } from '@/features/application/logic/fees';
import { formatCnic } from '@/features/application/schema/cnic';
import { formatMobile } from '@/features/application/schema/common';
import type { DraftValues } from '@/features/application/schema/draft';
import { testCentreLabel } from '@/features/application/test-centers';
import { portalDate } from '../application/settings';
import type { Database } from '../db/connection';
import { applicationDocuments, applications, users, vouchers } from '../db/schema';
import { cnic, fullName, ownedVoucher, posts } from './applicants';

export function eligibilityQuery(db: Pick<Database, 'select'>) {
  // One application per account. Check attachment presence without joining or exposing storage records.
  const attached = (path: string) => sql<boolean>`exists (
    select 1 from ${applicationDocuments} where ${applicationDocuments.applicationId} = ${applications.id}
    and ${applicationDocuments.fieldPath} = ${path})`;
  return db.select({
    id: applications.id, submitted: applications.submittedAt, fullName, cnic, posts,
    data: sql<DraftValues>`${applications.data}`, dob: applications.dateOfBirth,
    father: applications.fatherName, domicile: applications.domicile, gender: applications.gender,
    email: users.email, mobile: users.mobile, city: applications.testCentre,
    voucher: vouchers.voucherNo, status: vouchers.status, fee: applications.feeTotal,
    rate: applications.feePerPost, photo: attached('personal.photo'), bundle: attached('documents.bundle'),
  }).from(applications).innerJoin(users, eq(users.id, applications.userId))
    .leftJoin(vouchers, ownedVoucher).where(isNotNull(applications.submittedAt))
    .orderBy(applications.submittedAt, applications.id);
}

type Candidate = Awaited<ReturnType<typeof eligibilityQuery>>[number];
type Value = string | number | null | undefined;
const yesNo = (value?: boolean) => value === undefined ? '' : value ? 'Yes' : 'No';
const join = (items: Value[], separator = ' | ') =>
  items.filter(value => value != null && value !== '').join(separator);
const duration = (years?: number, months?: number) =>
  years == null && months == null ? '' : (years ?? 0) + ' yr ' + (months ?? 0) + ' mo';

function reviewFields(row: Partial<Candidate>, config: ApplicationConfig) {
  const data = row.data ?? {};
  const personal = data.personal;
  const address = personal?.address;
  const dob = row.dob || personal?.dateOfBirth;
  const age = ageParts(dob, config);
  const city = testCentreLabel(row.city || data.testCenter || '');
  const applied = postKeys.filter(key => (row.posts ?? data.posts)?.includes(key));
  const allLines = feeBreakdown(applied, row.rate ?? config.feePerPost, data.postLicenceStreams);
  const qualification = data.relevantQualification === otherQualificationValue
    ? data.relevantQualificationOther || 'Other' : data.relevantQualification;
  const technical = data.technical;
  const orgs = data.techExperience?.orgs;
  const atc = data.atc;
  const jobs = data.experience;
  const investigations = data.investigationExperience;
  const fields: Record<string, Value> = {
    'Application ID': row.id, 'Submitted (PKT)': row.submitted && portalDate(row.submitted),
    'Name': row.fullName, 'Father / husband name': row.father || personal?.fatherName,
    'CNIC': formatCnic(row.cnic || personal?.cnic), 'Passport number': personal?.passportNumber,
    'Mobile': formatMobile(personal?.mobile || row.mobile),
    'Email': personal?.email || row.email, 'Date of birth': dob, 'Age as of': config.closingDate || config.today,
    'Age (years)': age?.years, 'Exact age': age && ageText(age),
    'Domicile': row.domicile || personal?.domicile, 'Quota': personal?.quota,
    'Gender': row.gender || personal?.gender, 'Religion': personal?.religion, 'Disability': personal?.disability,
    'Province': address?.province, 'District': address?.districtOther || address?.district,
    'City': address?.cityOther || address?.city, 'Tehsil': address?.tehsil,
    'Permanent address': address?.permanentAddress, 'Current address': address?.temporaryAddress,
    'Test city': city, 'Test center': reportingCentre(city),
    'Posts and streams': join(reportPostLabels({ applied, allLines })),
    'Categories': join(allLines.map(line => line.category)),
    'Relevant qualification': qualification,
    'Technical qualifications': join(technical?.qualifications?.map(q => technicalQualificationLabels[q.code] ?? q.code) ?? [])
      || technical?.qualification,
    'Technical training and specialities': join(technical?.qualifications?.map(q =>
      join([q.code, q.institute, q.speciality, q.militarySpeciality], ' / ')) ?? [])
      || join([technical?.qualification, technical?.trainingInstitute, technical?.speciality], ' / '),
    'PCAA licence holder': yesNo(technical?.pcaa?.holder), 'PCAA licence number': technical?.pcaa?.number,
    'PCAA valid and certified': yesNo(technical?.pcaa?.valid), 'Driving licence': data.driving?.licenceType,
    'General experience (years)': totalExperience(jobs),
    'Technical experience (years)': totalTechnicalExperience(orgs),
    'Investigation experience (years)': totalInvestigationExperience(investigations),
    'ATC years': atc?.years, 'ATC months': atc?.months, 'ATC sector': atc?.sector, 'ATC institute': atc?.institute,
    'Technical employers and aircraft': join((orgs ?? []).map(org =>
      join([org.name, org.sector, join((org.aircraft ?? []).map(a =>
        join([a.type, duration(a.years, a.months)], ' / ')), ', ')], ' / '))),
    'Investigation experience': join((investigations ?? []).map(item =>
      join([item.name, item.institute, duration(item.years)], ' / '))),
    'Investigation courses': join((data.courses ?? []).filter(item => item.ticked)
      .map(item => join([item.other || item.name, item.institute], ' / '))),
    'Investigations and aircraft': join((data.additionalInformation ?? []).map(item =>
      join([item.name, item.count === 11 ? 'More than 10' : item.count,
        join((item.rows ?? []).map(a => join([a.type, a.registrationNo], ' / ')), ', ')], ' / '))),
    'Office and IT skills': join((data.office ?? []).filter(item => item.level || item.other)
      .map(item => join([item.other || item.name, item.level], ' / '))),
    'Advertised education by post': join(applied.map(key => postFor(key).label + ' — ' + postFor(key).eduText)),
    'Advertised experience by post': join(applied.map(key => postFor(key).label + ' — ' + postFor(key).expText)),
    'Skill tests by post': join(applied.map(key => {
      const post = postFor(key);
      return join([post.label, post.skill, post.typing && post.typing + ' typing WPM',
        post.shorthand && post.shorthand + ' shorthand WPM'], ' / ');
    })),
    'Photograph attached': yesNo(row.photo), 'Documents PDF attached': yesNo(row.bundle),
    'Declaration accepted': yesNo(data.declarationAccepted),
    'Voucher number': row.voucher, 'Voucher status': row.status ?? 'Not issued', 'Application fee (Rs)': row.fee,
  };
  return { fields, qualification };
}

export function eligibilityCsv(rows: Candidate[], config: ApplicationConfig) {
  const submitted = rows.filter(row => row.submitted);
  const academics = submitted.reduce((n, row) => Math.max(n, row.data.academics?.length ?? 0), 1);
  const jobs = submitted.reduce((n, row) => Math.max(n, row.data.experience?.length ?? 0), 1);
  function record(row: Partial<Candidate>) {
    const { fields, qualification } = reviewFields(row, config);
    for (let i = 0; i < academics; i++) {
      const academic = row.data?.academics?.[i];
      const prefix = 'Academic ' + (i + 1) + ' ';
      fields[prefix + 'qualification'] = i === 0 ? qualification || academic?.level : academic?.levelOther || academic?.level;
      fields[prefix + 'institute'] = academic?.institute;
      fields[prefix + 'obtained marks / CGPA'] = academic?.obtained;
      fields[prefix + 'total marks / CGPA'] = academic?.total;
    }
    for (let i = 0; i < jobs; i++) {
      const job = row.data?.experience?.[i];
      const prefix = 'Job ' + (i + 1) + ' ';
      fields[prefix + 'organisation'] = job?.organisation;
      fields[prefix + 'designation'] = job?.designation;
      fields[prefix + 'from'] = job?.from;
      fields[prefix + 'to'] = job?.to;
      fields[prefix + 'years'] = yearsFromRange(job?.from, job?.to) ?? job?.years;
    }
    return fields;
  }
  const headers = Object.keys(record({}));
  const lines = [headers.map(csvCell).join(',')];
  for (const row of submitted) {
    const values = record(row);
    lines.push(headers.map(header => csvCell(values[header] ?? '')).join(','));
  }
  return { rowCount: submitted.length, csv: '\uFEFF' + lines.join('\r\n') + '\r\n' };
}
