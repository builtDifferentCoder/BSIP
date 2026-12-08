import { militarySpecialities, technicalQualificationCodes } from '../data/technical-qualifications';
import { describe, expect, it } from 'vitest';
import { amountInWords } from '../logic/amount-in-words';
import { ageParts, ageText } from '../logic/age';
import {
  groupsFor, selectedLicenceCategories, officeRowsFor, qualificationOptionsFor,
  legacyFeeBreakdown, totalFee, visibleBlocks,
} from '../logic/derive';
import { withAccountContact } from '../logic/account-contact';
import { checkEligibility } from '../logic/eligibility';
import { totalExperience, totalInvestigationExperience, totalTechnicalExperience, yearsFromRange } from '../logic/experience';
import { applicationFixture, config } from './fixtures';

describe('reference computations', () => {
  it('derives the visible blocks for each group and combines mixed posts', () => {
    expect(visibleBlocks(['tech-supt'])).toEqual({ technical: true, office: true, driver: false, experience: false, it: false });
    expect(visibleBlocks(['driver'])).toEqual({ technical: false, office: false, driver: true, experience: false, it: false });
    for (const post of ['medical-asst', 'hf-asst'] as const) {
      expect(visibleBlocks([post])).toEqual({ technical: false, office: false, driver: false, experience: true, it: false });
    }
    expect(visibleBlocks(['udc'])).toEqual({ technical: false, office: true, driver: false, experience: true, it: false });
    expect(visibleBlocks(['it-asst'])).toEqual({ technical: false, office: true, driver: false, experience: true, it: true });
    const mixed = ['it-asst', 'driver', 'tech-supt', 'tech-asst-ops'] as const;
    expect(visibleBlocks(mixed)).toEqual({ technical: true, office: true, driver: true, experience: true, it: true });
    expect(groupsFor(mixed)).toEqual(['tech', 'it', 'driver']);
    expect(officeRowsFor(mixed)).toContain('Networking');
    expect(officeRowsFor(['udc'])).not.toContain('Networking');
    expect(officeRowsFor(['driver'])).toEqual([]);
  });

  it('derives catalogue-ordered choices and combines only distinct fees', () => {
    const mixed = ['driver', 'tech-asst-oproom', 'tech-supt', 'tech-sup-ats'] as const;
    expect(selectedLicenceCategories(mixed)).toEqual(['B1', 'ATC', 'B1/B2']);
    expect(selectedLicenceCategories(['driver'])).toEqual([]);
    const qualifications = qualificationOptionsFor(mixed);
    expect(qualifications[0]?.label).toBe('Pre-Engineering (2nd Class / Grade C)');
    expect(qualifications.filter(({ value }) => value === 'others')).toEqual([{ label: 'Others — specify', value: 'others' }]);
    expect(totalFee([], 1500)).toBe(0);
    expect(totalFee(['tech-sup-ats', 'tech-asst-ats'], 1500)).toBe(1500);
    expect(totalFee(['tech-supt', 'tech-asst-oproom', 'udc'], 1500, { 'tech-asst-oproom': ['B1', 'B2'] })).toBe(4500);
    expect(totalFee(['udc'], 1500)).toBe(1500);
    expect(totalFee(['udc', 'udc', 'driver'], 1500)).toBe(3000);
    expect(totalFee(['udc', 'driver', 'it-asst'], 1500)).toBe(4500);
  });

  it('charges one fee per licence category for B1 and B2 technical posts', () => {
    // Two B1 posts share one fee.
    expect(totalFee(['tech-supt', 'tech-sup-ops'], 1500)).toBe(1500);
    // A B1 post and a B2 post are two fees.
    expect(totalFee(['tech-supt', 'tech-sup-fdr'], 1500)).toBe(3000);
    // Every B1 and B2 post together: still two fees.
    expect(totalFee(['tech-supt', 'tech-sup-ops', 'tech-sup-tech', 'tech-asst-wreck', 'tech-asst-tech', 'tech-sup-fdr', 'tech-asst-cvr'], 1500)).toBe(3000);
    // A B1/B2 post joins the category ticked under it.
    expect(totalFee(['tech-supt', 'tech-asst-oproom'], 1500, { 'tech-asst-oproom': ['B1'] })).toBe(1500);
    expect(totalFee(['tech-supt', 'tech-asst-oproom'], 1500, { 'tech-asst-oproom': ['B2'] })).toBe(3000);
    expect(totalFee(['tech-asst-oproom', 'tech-asst-ops'], 1500, { 'tech-asst-oproom': ['B1', 'B2'], 'tech-asst-ops': ['B2'] })).toBe(3000);
    // Until a stream is chosen, the B1/B2 post costs one fee on its own.
    expect(totalFee(['tech-asst-oproom'], 1500)).toBe(0);
        expect(totalFee(['tech-supt', 'tech-sup-ats', 'tech-asst-ats', 'udc'], 1500)).toBe(4500);
    expect(legacyFeeBreakdown(['udc', 'tech-sup-ops', 'tech-supt'], 1500).map(({ key, posts }) => [key, posts]))
      .toEqual([['category:B1', ['tech-supt', 'tech-sup-ops']], ['post:udc', ['udc']]]);
  });

  it('calculates age with the sample’s day and month borrowing', () => {
    expect(ageParts('2008-05-01', config)).toEqual({ years: 18, months: 0, days: 0 });
    expect(ageParts('2000-05-02', { ...config, closingDate: '2026-05-01' })).toEqual({ years: 25, months: 11, days: 29 });
    expect(ageText({ years: 18, months: 0, days: 0 })).toBe('18 years, 0 months, 0 days');
    expect(ageParts(undefined, config)).toBeNull();
    expect(ageParts('invalid', config)).toBeNull();
    expect(ageParts('2000-01-01', { today: 'invalid' })).toBeNull();
  });

  it('computes experience and percentages for partial and complete rows', () => {
    expect(yearsFromRange(2020, 2022)).toBe(2);
    expect(yearsFromRange(2022, 2020)).toBeUndefined();
    expect(yearsFromRange(undefined, 2020)).toBeUndefined();
    expect(yearsFromRange(2020)).toBeUndefined();
    expect(totalTechnicalExperience()).toBe(0);
    expect(totalTechnicalExperience([{ aircraft: [{ years: 1, months: 3 }, { months: 1 }, {}] }, {}])).toBe(1.3);
    expect(totalInvestigationExperience()).toBe(0);
    expect(totalInvestigationExperience([{ years: 0.5 }, {}, { years: 1 }])).toBe(1.5);
    expect(totalExperience()).toBe(0);
    expect(totalExperience([{ from: 2020, to: 2022, years: 40 }, { years: 1.5 }, { years: -1 }, {}])).toBe(3.5);
  });

  it.each([
    [0, 'Zero rupees only'], [1, 'One rupee only'], [1500, 'One thousand five hundred rupees only'],
    [4500, 'Four thousand five hundred rupees only'], [27000, 'Twenty-seven thousand rupees only'],
    [1000023, 'One million twenty-three rupees only'], [101, 'One hundred one rupees only'],
    [30, 'Thirty rupees only'],
  ])('spells %i in English', (amount, expected) => {
    expect(amountInWords(amount)).toBe(expected);
  });

  it('rejects invalid rupee amounts', () => {
    for (const value of [-1, 2.2, Infinity]) expect(() => amountInWords(value)).toThrow(RangeError);
  });
});

describe('eligibility outcomes and field paths', () => {
  it.each(['tech', 'driver', 'udc-it', 'tech-driver'] as const)('accepts a complete %s application', (scenario) => {
    expect(checkEligibility(applicationFixture(scenario), config)).toEqual({
      status: 'eligible', incomplete: [], fails: [], warnings: [],
    });
  });

  it('halts first on missing posts', () => {
    expect(checkEligibility({}, config).incomplete[0]?.path).toBe('posts');
  });

  it('checks qualifications against every selected post and its streams', () => {
    const values = applicationFixture();
    const check = (posts: NonNullable<typeof values.posts>, qualifications: NonNullable<NonNullable<typeof values.technical>['qualifications']>,
      streams: ('B1' | 'B2')[] = ['B1', 'B2']) => checkEligibility({
      ...values, posts, technical: { qualifications },
      ...(posts.includes('tech-asst-oproom') && { postLicenceStreams: { 'tech-asst-oproom': streams } }),
    }, config);
    expect(check(['tech-supt'], [{ code: 'MILITARY', militarySpeciality: 'B1', institute: 'Demo' }]).status).toBe('eligible');
    expect(check(['tech-sup-ats'], [{ code: 'ATS', institute: 'Demo' }]).status).toBe('eligible');
    expect(check(['tech-supt', 'tech-sup-fdr'], [{ code: 'EQUIVALENT', speciality: 'Airframe', institute: 'Demo' }]).status).toBe('eligible');
    expect(check(['tech-asst-oproom'], [{ code: 'B1', institute: 'Demo' }]).status).toBe('eligible');
    expect(check(['tech-asst-oproom'], [{ code: 'B1', institute: 'Demo' }], ['B2']).fails[0]?.message)
      .toContain('requires the B2 qualification');
    expect(check(['tech-asst-oproom'], [{ code: 'B2', institute: 'Demo' }], ['B2']).status).toBe('eligible');
    expect(check(['tech-sup-ats'], [{ code: 'B2', institute: 'Demo' }]).status).toBe('not_eligible');
    expect(check(['udc'], [{ code: 'B1', institute: 'Demo' }]).fails).toContainEqual(expect.objectContaining({
      message: expect.stringContaining('requires the Non-technical qualification'),
    }));
  });

  it('handles exact age thresholds and the configured closing date', () => {
    const values = applicationFixture('driver');
    const check = (dateOfBirth: string, closingDate?: string) =>
      checkEligibility({ ...values, personal: { ...values.personal, dateOfBirth } }, { ...config, closingDate });
    expect(check('2008-05-01').status).toBe('eligible');
    expect(check('2008-05-02').warnings[0]?.message).toContain('as of today');
    expect(check('2008-05-02', '2026-05-02').status).toBe('eligible');
    expect(check('2001-05-02', '2026-05-02').status).toBe('eligible');
    expect(check('2000-05-03', '2026-05-02').status).toBe('eligible');
    expect(check('2000-05-02', '2026-05-02').warnings[0]?.message).toContain('as of closing date (2026-05-02)');
  });

  it('matches qualifications per post, including the sample Others branch', () => {
    const values = applicationFixture('tech-driver');
    expect(checkEligibility({ ...values, relevantQualification: 'Primary' }, config).fails[0]?.message)
      .toContain('Technical Superintendent (BPS-15)');
    expect(checkEligibility({ ...values, relevantQualification: 'Diploma in Psychology' }, config).fails).toHaveLength(2);
    expect(checkEligibility({ ...values, relevantQualification: 'others' }, config).incomplete[0]?.path)
      .toBe('relevantQualificationOther');
    expect(checkEligibility({ ...values, relevantQualification: 'others', relevantQualificationOther: 'Other diploma' }, config).status).toBe('eligible');
  });

  it('orders missing identity, documents, and signs an invalid identity as a fail', () => {
    const result = checkEligibility({ posts: ['driver'], personal: {
      fullName: ' ', address: { district: 'Other' }, mobile: '10000000000',
    } }, config);
    expect(result.status).toBe('incomplete');
    expect(result.incomplete.map((item) => item.path)).toEqual([
      'personal.fullName', 'personal.fatherName', 'personal.dateOfBirth', 'personal.email',
      'personal.address.permanentAddress', 'personal.address.tehsil', 'personal.address.city', 'personal.address.temporaryAddress', 'personal.address.districtOther',
      'personal.domicile', 'personal.address.province', 'personal.gender', 'personal.religion', 'personal.disability', 'personal.quota', 'relevantQualification', 'academics.0.obtained', 'academics.0.total',
      'technical.qualifications', 'driving.licenceType', 'documents.bundle', 'personal.photo',
      'testCenter',
    ]);
    expect(result.fails.map((item) => item.path)).toEqual(['personal.mobile']);
  });

  it('checks experience even while licence evidence is missing', () => {
    const result = checkEligibility({ ...applicationFixture(), technical: undefined, techExperience: undefined }, config);
    expect(result.incomplete.map(({ path }) => path)).toEqual([
      'technical.qualifications', 'techExperience.orgs.0.name',
    ]);
    expect(result.warnings).toEqual([]);
  });

  it('validates PCAA evidence', () => {
    const values = applicationFixture();
    const check = (technical: typeof values.technical) => checkEligibility({
      ...values, technical: { ...values.technical, ...technical },
    }, config);
    const invalid = check({ pcaa: { holder: true } });
    expect(invalid.fails[0]?.path).toBe('technical.pcaa.valid');
    expect(invalid.incomplete[0]?.path).toBe('technical.pcaa.number');
    expect(check({ pcaa: { holder: true, valid: true, number: 'XYZ' } }).incomplete.map(({ path }) => path))
      .toEqual([]);
    expect(check({ pcaa: { holder: true, valid: true, number: 'XYZ' } }).status)
      .toBe('eligible');
  });

  it('checks course details without requiring former Section 3 uploads', () => {
    const result = checkEligibility({
      ...applicationFixture(), techExperience: { orgs: [{ name: 'Example Org' }, {}] },
      investigationExperience: [{ years: 1 }, {}, { years: 0 }],
      atc: { institute: 'ATC Institute' },
      courses: [{ name: 'Other', ticked: true }, { name: 'Other — 2nd course' }, { ticked: true }],
      office: [{ name: 'Word', level: 'Trained' }, { name: 'Excel', level: 'Self' }, { level: 'Trained' }],
    }, config);
    expect(result.incomplete.map(({ path }) => path)).toEqual([
      'courses.0.other', 'courses.2.name',
    ]);
  });

  it.each([
    ['medical-asst', 'Pre-Medical (Intermediate)'], ['hf-asst', 'Intermediate'],
  ] as const)('requires experience for %s', (post, relevantQualification) => {
    const values = { ...applicationFixture('driver'), posts: [post], relevantQualification, technical: { qualifications: [{
      code: post === 'medical-asst' ? 'MED' as const : 'HF' as const, institute: 'Demo',
    }] } };
    expect(checkEligibility(values, config).incomplete.map(({ path }) => path)).toEqual([
      'experience.0.years',
    ]);
    expect(checkEligibility({
      ...values, experience: [{ years: 1 }],
    }, config).status).toBe('eligible');
  });

  it('requires a test centre and accepts a driver licence without images', () => {
    const values = applicationFixture('driver');
    expect(checkEligibility({ ...values, driving: { licenceType: 'LTV' }, testCenter: undefined }, config)
      .incomplete.map(({ path }) => path)).toEqual(['testCenter']);
  });
});

it('fills blank application contacts from the account and preserves edits', () => {
  const account = { mobile: '03001234567', email: 'account@example.invalid' };
  expect(withAccountContact({}, account)).toEqual({ personal: account });
  expect(withAccountContact({ personal: { mobile: '  ', email: '' }, posts: ['driver'] }, account))
    .toEqual({ personal: account, posts: ['driver'] });
  const edits = { mobile: '03101234567', email: 'edited@example.invalid' };
  expect(withAccountContact({ personal: edits }, account)).toEqual({ personal: edits });
});

it('reports a single examination warning for None instead of qualification failures', () => {
  const values = applicationFixture('tech-driver');
  expect(checkEligibility({ ...values, technical: { qualifications: [{ code: 'NONE' }] } }, config)).toEqual({
    status: 'eligible_with_warnings', incomplete: [], fails: [],
    warnings: [{ path: 'technical.qualifications', message: 'If you select None, your application will still be accepted — but you will be automatically rejected for the examination test.' }],
  });
});

it('lists None last and keeps military speciality codes behind their advertised labels', () => {
  expect(technicalQualificationCodes.at(-1)).toBe('NONE');
  expect(militarySpecialities).toEqual([
    { value: 'B1', label: 'B1 = Airframe/Engine' },
    { value: 'B2', label: 'B2 = Avionics Air/Electric/Airborne Radar/Airborne Radio' },
    { value: 'ATS', label: 'ATC = Ground Radar / Ground Radio' },
  ]);
});
