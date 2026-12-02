import { describe, expect, it } from 'vitest';
import { amountInWords } from '../logic/amount-in-words';
import { ageParts, ageText } from '../logic/age';
import {
  experienceRequired, groupsFor, licenceCategoriesFor, officeRowsFor, qualificationOptionsFor,
  totalFee, visibleBlocks,
} from '../logic/derive';
import { checkEligibility } from '../logic/eligibility';
import { percentage, totalExperience, totalInvestigationExperience, totalTechnicalExperience, yearsFromRange } from '../logic/experience';
import { applicationFixture, config, fileRef } from './fixtures';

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
    expect(experienceRequired(['udc', 'it-asst'])).toBe(false);
    expect(experienceRequired(['tech-supt'])).toBe(true);
  });

  it('derives catalogue-ordered choices and combines only distinct fees', () => {
    const mixed = ['driver', 'tech-asst-oproom', 'tech-supt', 'tech-sup-ats'] as const;
    expect(licenceCategoriesFor(mixed)).toEqual(['B1', 'ATC', 'B2', 'Equivalent', 'Others', 'None']);
    expect(licenceCategoriesFor(['tech-asst-oproom'])).toEqual(['B1', 'B2', 'Equivalent', 'Others', 'None']);
    expect(licenceCategoriesFor(['driver'])).toEqual([]);
    const qualifications = qualificationOptionsFor(mixed);
    expect(qualifications[0]?.label).toBe('Pre-Engineering (2nd Class / Grade C)');
    expect(qualifications.filter(({ value }) => value === 'others')).toEqual([{ label: 'Others — specify', value: 'others' }]);
    expect(totalFee([], 1500)).toBe(0);
    expect(totalFee(['udc'], 1500)).toBe(1500);
    expect(totalFee(['udc', 'udc', 'driver'], 1500)).toBe(3000);
    expect(totalFee(['udc', 'driver', 'it-asst'], 1500)).toBe(4500);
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
    expect(percentage(2, 3)).toBe(66.7);
    expect([percentage(), percentage(1), percentage(0, 2), percentage(1, 0)]).toEqual(Array(4).fill(undefined));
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

  it('halts first on missing or incompatible posts', () => {
    expect(checkEligibility({}, config).incomplete[0]?.path).toBe('posts');
    const result = checkEligibility({ posts: ['tech-supt', 'tech-sup-fdr'] }, config);
    expect(result.status).toBe('not_eligible');
    expect(result.fails[0]?.path).toBe('posts');
  });

  it('returns the exact licence failure and accepts either B1/B2 category', () => {
    const values = applicationFixture();
    const result = checkEligibility({ ...values, technical: { ...values.technical, qualification: 'B2' } }, config);
    expect(result.fails).toEqual([{
      path: 'technical.qualification',
      message: 'The post Technical Superintendent (BPS-15) requires a B1 licence (yours: B2).',
    }]);
    for (const qualification of ['B1', 'B2', 'Equivalent', 'Others'] as const) {
      expect(checkEligibility({ ...values, posts: ['tech-asst-oproom'], technical: { ...values.technical, qualification } }, config).status).toBe('eligible');
    }
    expect(checkEligibility({
      ...values, posts: ['tech-asst-oproom'], technical: { ...values.technical, qualification: 'ATC' },
    }, config).fails[0]?.message).toContain('requires a B1/B2 licence');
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
      fullName: ' ', address: { district: 'Other' }, mobile: '10000000000', cnic: '123',
    } }, config);
    expect(result.status).toBe('incomplete');
    expect(result.incomplete.map((item) => item.path)).toEqual([
      'personal.fullName', 'personal.fatherName', 'personal.dateOfBirth',
      'personal.address.houseNo', 'personal.address.tehsil', 'personal.address.city', 'personal.address.districtOther',
      'personal.domicile', 'personal.address.province', 'personal.gender', 'relevantQualification',
      'driving.licenceType', 'driving.front', 'driving.back', 'personal.photo', 'personal.cnicFront', 'personal.cnicBack',
      'personal.domicileScan', 'documents.degrees', 'academics.0.certificate', 'testCenter',
    ]);
    expect(result.fails.map((item) => item.path)).toEqual(['personal.cnic', 'personal.mobile']);
  });

  it('leaves None advisory and still requires technical experience', () => {
    const values = applicationFixture();
    const withNone = { ...values, technical: { qualification: 'None' as const } };
    expect(checkEligibility(withNone, config).status).toBe('eligible_with_warnings');
    const result = checkEligibility({ ...withNone, techExperience: undefined }, config);
    expect(result.incomplete[0]?.path).toBe('techExperience.orgs.0.name');
    expect(result.warnings[0]?.path).toBe('technical.qualification');
    expect(checkEligibility({ ...values, technical: undefined }, config).incomplete[0]?.path).toBe('technical.qualification');
  });

  it('validates training dates and PCAA evidence', () => {
    const values = applicationFixture();
    const check = (technical: typeof values.technical) => checkEligibility({
      ...values, technical: { ...values.technical, ...technical },
    }, config);
    expect(check({ trainingFrom: '2026-05-02' }).fails[0]?.path).toBe('technical.trainingFrom');
    expect(check({ trainingTo: '2023-01-01' }).fails[0]?.path).toBe('technical.trainingTo');
    const invalid = check({ pcaa: { holder: true } });
    expect(invalid.fails[0]?.path).toBe('technical.pcaa.valid');
    expect(invalid.incomplete[0]?.path).toBe('technical.pcaa.number');
    expect(check({ pcaa: { holder: true, valid: true, number: 'XYZ' } }).incomplete.map(({ path }) => path))
      .toEqual(['technical.pcaa.photo', 'technical.pcaa.validUptoPhoto']);
    expect(check({ pcaa: { holder: true, valid: true, number: 'XYZ', photo: fileRef(), validUptoPhoto: fileRef() } }).status)
      .toBe('eligible');
  });

  it('enforces named organisations, investigations, courses and office certificates in order', () => {
    const result = checkEligibility({
      ...applicationFixture(), techExperience: { orgs: [{ name: 'Example Org' }, {}] },
      investigationExperience: [{ years: 1 }, {}, { years: 0 }],
      atc: { institute: 'ATC Institute' },
      courses: [{ name: 'Other', ticked: true }, { name: 'Other — 2nd course' }, { ticked: true }],
      office: [{ name: 'Word', level: 'Trained' }, { name: 'Excel', level: 'Self' }, { level: 'Trained' }],
    }, config);
    expect(result.incomplete.map(({ path }) => path)).toEqual([
      'techExperience.orgs.0.certificate', 'investigationExperience.0.certificate', 'atc.certificate',
      'courses.0.other', 'courses.0.certificate', 'courses.2.name', 'office.0.certificate', 'office.2.certificate',
    ]);
  });

  it.each([
    ['medical-asst', 'Pre-Medical (Intermediate)'], ['hf-asst', 'Intermediate'],
  ] as const)('requires experience for %s', (post, relevantQualification) => {
    const values = { ...applicationFixture('driver'), posts: [post], relevantQualification };
    expect(checkEligibility(values, config).incomplete.map(({ path }) => path)).toEqual([
      'experience.0.years', 'documents.experience',
    ]);
    expect(checkEligibility({
      ...values, experience: [{ years: 1 }], documents: { ...values.documents, experience: [fileRef()] },
    }, config).status).toBe('eligible');
  });

  it('requires the driver licence images and a test center', () => {
    const values = applicationFixture('driver');
    expect(checkEligibility({ ...values, driving: { licenceType: 'LTV' }, testCenter: undefined }, config)
      .incomplete.map(({ path }) => path)).toEqual(['driving.front', 'driving.back', 'testCenter']);
  });
});
