import { drizzle } from 'drizzle-orm/neon-serverless';
import { expect, it, vi } from 'vitest';
import { applicationSettings } from '../application/settings';
import * as schema from '../db/schema';
import { eligibilityCsv, eligibilityQuery } from './eligibility-export';

vi.mock('server-only', () => ({}));

type Candidate = Parameters<typeof eligibilityCsv>[0][number];
const config = { ...applicationSettings(new Date(0)), today: '2031-01-01', closingDate: '2030-12-31' };
const candidate: Candidate = {
  id: 'fixture', fullName: '', father: null, dob: '2005-12-30', domicile: 'Punjab', gender: null,
  cnic: null, mobile: null, email: '', city: 'abbottabad', submitted: new Date(0),
  posts: ['tech-supt', 'tech-asst-ops'], rate: 10, fee: 20, voucher: null, status: null,
  photo: true, bundle: false, data: {},
};

it('selects submissions without requiring a voucher or joining multiple document rows', () => {
  const query = eligibilityQuery(drizzle.mock({ schema })).toSQL().sql;
  expect(query).toContain('"applications"."submitted_at" is not null');
  expect(query).toContain('left join "vouchers"');
  expect(query).not.toContain('join "application_documents"');
  expect(query).not.toContain('storage_key');
  expect(query).not.toContain('password_hash');
});

it('includes each submitted record once, across all voucher states, and preserves empty headers', () => {
  const states = ['verified', 'unverified', 'pending', 'rejected', null] as const;
  const result = eligibilityCsv([...states.map(status => ({ ...candidate, status })),
    { ...candidate, submitted: null }], config);
  expect(result.rowCount).toBe(5);
  expect(result.csv.trimEnd().split('\r\n')).toHaveLength(6);
  for (const status of states) expect(result.csv).toContain('"' + (status ?? 'Not issued') + '"');
  const empty = eligibilityCsv([], config);
  expect(empty.rowCount).toBe(0);
  expect(empty.csv).toContain('"Date of birth"');
  expect(empty.csv).toContain('"Academic 1 qualification"');
});

it('exports age at closing, all qualifications and jobs, separate experience totals and streams', () => {
  const row: Candidate = { ...candidate, data: {
    personal: { quota: 'AJK' }, relevantQualification: 'others', relevantQualificationOther: 'Special course',
    academics: [{ institute: 'Academy', obtained: 3.5, total: 4 }, { level: 'Other', levelOther: 'Advanced course' }],
    technical: { qualifications: [{ code: 'MILITARY', institute: 'School', militarySpeciality: 'B2' }] },
    experience: [{ from: 2020, to: 2022, years: 99 }, { years: 1.5, designation: '=1+1' }],
    techExperience: { orgs: [{ name: 'Workshop', aircraft: [{ type: 'Trainer', years: 1, months: 6 }] }] },
    investigationExperience: [{ years: 4 }], atc: { years: 2, months: 3 },
    postLicenceStreams: { 'tech-asst-ops': ['B2'] },
  } };
  const { csv } = eligibilityCsv([candidate, row], config);
  const [headers, first, second] = csv.slice(1).trimEnd().split('\r\n').map(line =>
    line.slice(1, -1).split('","'));
  expect(first).toHaveLength(headers.length);
  expect(second).toHaveLength(headers.length);
  const fields = Object.fromEntries(headers.map((header, index) => [header, second[index]]));
  expect(fields).toMatchObject({
    'Age as of': config.closingDate, 'Age (years)': '25', 'Exact age': '25 years, 0 months, 1 days',
    Domicile: 'Punjab', Quota: 'AJK', 'Test center': 'Islamabad / Rawalpindi', Categories: 'B1 | B2',
    'Academic 1 qualification': 'Special course', 'Academic 1 obtained marks / CGPA': '3.5',
    'Academic 2 qualification': 'Advanced course', 'Job 1 years': '2', 'Job 2 designation': "'=1+1",
    'General experience (years)': '3.5', 'Technical experience (years)': '1.5',
    'Investigation experience (years)': '4', 'ATC years': '2', 'ATC months': '3',
    'Technical training and specialities': 'MILITARY / School / B2',
  });
  expect(fields['Posts and streams']).toContain('B2');
  expect(eligibilityCsv([row], { ...config, closingDate: undefined }).csv).toContain(config.today);
});
