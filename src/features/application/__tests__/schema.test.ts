import { describe, expect, it } from 'vitest';
import { termsFor } from '../data/terms';
import { postFor, postKeys } from '../data/posts';
import { loginSchema, signupSchema, verifyIdentitySchema } from '../schema/auth';
import { draftSchema } from '../schema/draft';
import { recoverApplicationDraft } from '../schema/draft-recovery';
import { deriveApplicationTotals, normalizeForPosts } from '../schema/normalize';
import { receiptSchema } from '../schema/receipt';
import { submitSchema } from '../schema/submit';
import { applicationFixture, config, fileRef, technicalFixture } from './fixtures';

const draft = draftSchema(config);
const submit = submitSchema(config);

it('renames the legacy quota on draft recovery and accepts it unchanged on a submitted record', () => {
  const values = applicationFixture('driver');
  const stored = { ...values, personal: { ...values.personal, quota: 'NDC (ex-FATA)' } };
  expect(recoverApplicationDraft(stored).personal.quota).toBe('NMD (ex-FATA)');
  expect(submitSchema(config, { testCentre: values.testCenter }).parse(stored).personal?.quota).toBe('NDC (ex-FATA)');
  expect(stored.personal.quota).toBe('NDC (ex-FATA)');
  expect(draft.parse({ personal: { quota: 'AJK' } }).personal?.quota).toBe('AJK');
});

describe('draft and submission payloads', () => {
  it('supports a nearly empty draft, trims text and coerces supplied numeric fields', () => {
    expect(draft.parse({})).toEqual({});
    expect(draft.parse({ personal: { fullName: ' Name ', mobile: '' }, experience: [{ years: '2.5' }] }))
      .toMatchObject({ personal: { fullName: 'Name', mobile: undefined }, experience: [{ years: 2.5 }] });
    expect(draft.safeParse({ personal: { cnic: '123456789012' } }).success).toBe(false);
    expect(draft.safeParse({ experience: [{ years: true }] }).success).toBe(false);
    expect(draft.safeParse({ academics: [{ obtained: 30, total: 20 }] }).success).toBe(false);
    expect(draft.safeParse({ personal: { dateOfBirth: '2024-02-30' } }).success).toBe(false);
  });

  it.each(['tech', 'driver', 'udc-it', 'tech-driver'] as const)('parses the complete %s fixture', (scenario) => {
    expect(submit.safeParse(applicationFixture(scenario)).success).toBe(true);
  });

  it('rejects strict, unknown, cross-list or incompatible options', () => {
    for (const input of [
      { extra: 1 }, { personal: { unknown: 'x' } }, { posts: ['unknown'] },
      { posts: [] }, { posts: ['udc', 'udc'] },
      { personal: { address: { province: 'Punjab', district: 'Karachi East' } } },
      { posts: ['driver'], relevantQualification: 'Diploma in Psychology' },
      { testCenter: 'Invalid centre' }, { office: [{ name: 'Foo' }] }, { courses: [{ name: 'Foo' }] },
      { courses: [{ name: 'Other' }, { name: 'Other' }] },
      { additionalInformation: [{ count: 12 }] },
    ]) expect(draft.safeParse(input).success, JSON.stringify(input)).toBe(false);
    expect(draft.safeParse({ personal: { address: { province: 'Punjab', district: 'Other' } } }).success).toBe(true);
  });

  it('checks qualification rows and their conditional fields', () => {
    const values = applicationFixture();
    const b1 = { code: 'B1', institute: 'Demo' };
    for (const qualifications of [
      [], [{ ...b1, code: 'Unknown' }], [{ ...b1, institute: '' }], [b1, b1],
      [{ ...b1, code: 'EQUIVALENT' }], [{ ...b1, code: 'MILITARY' }],
      [{ ...b1, speciality: 'Airframe' }], [{ ...b1, militarySpeciality: 'B1' }],
      [{ ...b1, code: 'MILITARY', militarySpeciality: 'Other' }],
    ]) {
      expect(draft.safeParse({ ...values, technical: { qualifications } }).success).toBe(false);
      expect(submit.safeParse({ ...values, technical: { qualifications } }).success).toBe(false);
    }
    expect(submit.safeParse({ ...values, technical: { qualifications: [
      { code: 'MILITARY', institute: 'School', militarySpeciality: 'B1' },
      { code: 'EQUIVALENT', institute: 'Other school', speciality: 'Specialist' },
    ] } }).success).toBe(true);
    expect(submit.safeParse({ ...values, technical: undefined }).error?.issues[0]?.path).toEqual(['technical', 'qualifications']);
    expect(submit.safeParse({ ...values, testCenter: undefined, declarationAccepted: false }).error?.issues
      .map((issue) => issue.path)).toEqual([['testCenter'], ['declarationAccepted']]);
    expect(submit.safeParse({ ...values, academics: [...values.academics ?? [], { level: 'Other', obtained: 1, total: 2 }] })
      .error?.issues[0]?.path).toEqual(['academics', 1, 'levelOther']);
  });

  it('requires valid religion, disability and quota on submission', () => {
    const values = applicationFixture();
    for (const key of ['religion', 'disability', 'quota'] as const) {
      expect(draft.safeParse({ ...values, personal: { ...values.personal, [key]: 'Unknown' } }).success).toBe(false);
      expect(submit.safeParse({ ...values, personal: { ...values.personal, [key]: undefined } }).error?.issues[0]?.path)
        .toEqual(['personal', key]);
    }
  });

  it('accepts one required PDF within the independent bundle limit', () => {
    const values = applicationFixture();
    const file = fileRef('document', 'pdf');
    const schema = submitSchema({ ...config, documentsPdfMaxBytes: 1200 });
    expect(schema.safeParse({ ...values, documents: { bundle: file } }).success).toBe(true);
    for (const bundle of [undefined, [file], fileRef('image', 'jpg'), { ...file, bytes: 1201 }]) {
      expect(schema.safeParse({ ...values, documents: { bundle } }).success).toBe(false);
    }
    expect(draft.safeParse({ ...values, technical: { ...values.technical, certificate: file } }).success).toBe(false);
  });

  it('checks upload metadata, configured types and size', () => {
    expect(draft.safeParse({ personal: { photo: fileRef('photo', 'pdf') } }).success).toBe(false);
    expect(draft.safeParse({ documents: { experience: [{ ...fileRef(), bytes: config.maxUploadBytes + 1 }] } }).success).toBe(false);
    expect(draft.safeParse({ personal: { photo: { ...fileRef(), viewUrl: 'http://example.invalid' } } }).success).toBe(false);
    expect(draft.safeParse({ personal: { photo: { file: 'local-browser-file' } } }).success).toBe(false);
    expect(draftSchema({ ...config, allowedUploadTypes: ['.pdf'] })
      .safeParse({ documents: { experience: [fileRef('degree', 'png')] } }).success).toBe(false);
  });
});

describe('normalization', () => {
  it('drops technical and driving blocks from UDC and overwrites invented numbers', () => {
    const values = applicationFixture('tech-driver');
    values.posts = ['udc'];
    values.academics = [{ obtained: 66, total: 100 }];
    values.experience = [{ from: 2020, to: 2023, years: 90 }];
    values.office = [{ name: 'Networking' }, { name: 'Word' }];
    values.atc = {};
    values.investigationExperience = [];
    values.courses = [];
    values.additionalInformation = [];
    const normalized = normalizeForPosts(values);
    expect(normalized.technical?.qualifications).toEqual(values.technical?.qualifications);
    expect(normalized).not.toHaveProperty('driving');
    expect(normalized).not.toHaveProperty('techExperience');
    expect(normalized).not.toHaveProperty('atc');
    expect(normalized).not.toHaveProperty('investigationExperience');
    expect(normalized).not.toHaveProperty('courses');
    expect(normalized).not.toHaveProperty('additionalInformation');
    expect(normalized.office).toEqual([{ name: 'Word' }]);
    expect(normalized.academics?.[0]).toEqual({ obtained: 66, total: 100 });
    expect(normalized.experience?.[0]?.years).toBe(3);
    expect(normalized.personal).not.toBe(values.personal);
    expect(draft.safeParse(normalized).success).toBe(true);
    expect(deriveApplicationTotals(values, config)).toMatchObject({
      age: { years: 22 }, experience: 3, feeTotal: 1500, technicalExperience: 0, investigationExperience: 0,
    });
  });

  it('drops hidden specified fields and dependant technical evidence', () => {
    const values = applicationFixture();
    values.technical = {
      pcaa: { holder: false, number: 'hidden', valid: true, photo: fileRef() },
    };
    values.relevantQualificationOther = 'hidden';
    values.personal = { ...values.personal, address: { ...values.personal?.address, districtOther: 'hidden' } };
    expect(normalizeForPosts(values)).toMatchObject({ technical: { pcaa: { holder: false } } });
    expect(normalizeForPosts(values).technical).not.toHaveProperty('certificate');
    expect(normalizeForPosts(values)).not.toHaveProperty('relevantQualificationOther');
    expect(normalizeForPosts(values).personal?.address).not.toHaveProperty('districtOther');
  });
});

describe('authentication and receipt payloads', () => {
  it('normalizes identity while matching the original password exactly', () => {
    const payload = {
      cnic: '82303-8146000-1', mobile: '03001234567', email: ' Candidate@EXAMPLE.invalid ', fullName: ' Candidate Name ',
      password: 'Passphrase 123 ', confirmPassword: 'Passphrase 123 ',
    };
    expect(signupSchema.parse(payload)).toMatchObject({
      fullName: 'Candidate Name', cnic: '8230381460001', mobile: '03001234567', email: 'candidate@example.invalid', password: payload.password,
    });
    expect(signupSchema.safeParse({ ...payload, role: 'admin' }).success).toBe(false);
    expect(signupSchema.safeParse({ ...payload, confirmPassword: payload.password.trim() }).success).toBe(false);
    expect(loginSchema.parse({ cnic: payload.cnic, password: payload.password }).cnic).toBe('8230381460001');
    expect(verifyIdentitySchema.parse({ cnic: payload.cnic, mobile: payload.mobile }).cnic).toBe('8230381460001');
    expect(loginSchema.safeParse({ cnic: payload.cnic, password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ cnic: payload.cnic, password: 'é'.repeat(37) }).success).toBe(false);
  });

  it('checks receipt reference, issued dates, channel, amount, format and size', () => {
    const schema = receiptSchema({ ...config, issuedOn: '2026-04-20', voucherAmount: 1500 });
    const receipt = {
      transactionRef: ' REF-123 ', paidOn: '2026-05-01', paymentChannel: 'Bank branch',
      paidAmount: '1500', receipt: fileRef('receipt', 'pdf'),
    };
    expect(schema.parse(receipt)).toMatchObject({ transactionRef: 'REF-123', paidAmount: 1500 });
    for (const input of [
      { paidAmount: 1499 }, { paidAmount: 1500.5 }, { paidOn: '2026-04-19' }, { paidOn: '2026-05-02' },
      { transactionRef: 'wrong ref' }, { paymentChannel: '1Bill' }, { receipt: { ...receipt.receipt, bytes: config.maxUploadBytes + 1 } },
    ]) expect(schema.safeParse({ ...receipt, ...input }).success).toBe(false);
  });

  it('has 18 posts and formats the category fee in the terms', () => {
    expect(postKeys).toHaveLength(18);
    expect(postKeys.reduce((sum, key) => sum + postFor(key).seats, 0)).toBe(34);
    expect(termsFor(2190).terms).toHaveLength(20);
    expect(termsFor(2190).sections[1].paragraphs[0]).toContain('Rs. 2,190/- per category');
    expect(termsFor(2190).notes).toHaveLength(3);
  });
});

it('allows a retired test centre only when retaining the saved value', () => {
  const retired = 'Retired test centre';
  const values = { ...applicationFixture('driver'), testCenter: retired };
  expect(draftSchema(config).safeParse(values).success).toBe(false);
  expect(draftSchema(config, retired).safeParse(values).success).toBe(true);
  expect(submitSchema(config, { testCentre: retired }).safeParse(values).success).toBe(true);
});


it('recomputes the temporary address and validates the chosen city against its province', () => {
  const values = applicationFixture('driver');
  const schema = draftSchema(config);
  const address = { ...values.personal?.address, temporaryAddress: 'Client copy' };
  expect(schema.parse({ ...values, personal: { ...values.personal, address } }).personal?.address?.temporaryAddress)
    .toBe('House 1, Lahore, Lahore, Lahore, Punjab');
  const wrongCity = schema.safeParse({ ...values, personal: { ...values.personal, address: { ...address, city: 'Karachi' } } });
  expect(wrongCity.error?.issues.map(({ path }) => path)).toContainEqual(['personal', 'address', 'city']);
  const otherCity = schema.parse({ ...values, personal: { ...values.personal, address: { ...address, city: 'Other', cityOther: 'Village A' } } });
  expect(otherCity.personal?.address?.temporaryAddress).toBe('House 1, Lahore, Village A, Lahore, Punjab');
});


it('validates decimal marks and CGPA in active rows', () => {
  const values = applicationFixture();
  const verify = (academics: unknown) => submitSchema(config).safeParse({ ...values, academics });
  expect(verify([{ obtained: 0, total: 100 }, { level: 'Matric', obtained: 3.45, total: 4 }]).success).toBe(true);
  expect(verify([{ obtained: 3.456, total: 4 }]).success).toBe(false);
  expect(verify([{ obtained: 3.45, total: 3 }]).error?.issues[0]?.message)
    .toBe('Obtained marks / CGPA cannot be more than the total');
  expect(verify([{ obtained: 0, total: 0 }]).error?.issues[0]?.path).toEqual(['academics', 0, 'total']);
  expect(verify([{ obtained: 3.45, total: 4 }, { level: 'Matric' }]).error?.issues.map(({ path }) => path))
    .toEqual([['academics', 1, 'obtained'], ['academics', 1, 'total']]);
});


it('accepts trained software without optional attachments', () => {
  const values = applicationFixture();
  expect(submitSchema(config).safeParse({ ...values, office: [{ name: 'Word', level: 'Trained' }] }).success).toBe(true);
  expect(draftSchema(config).safeParse({ documents: { degrees: [fileRef()] } }).success).toBe(false);
});

it.each(['tech-asst-oproom', 'tech-asst-ops'] as const)('requires streams only for the selected %s post', (post) => {
  const schema = draftSchema(config);
  expect(schema.safeParse({ posts: [post] }).error?.issues[0]).toMatchObject({
    path: ['postLicenceStreams', post], message: expect.stringContaining('Select B1, B2 or both for'),
  });
  expect(schema.safeParse({ posts: [post], postLicenceStreams: { [post]: [] } }).success).toBe(false);
  expect(schema.safeParse({ posts: [post], postLicenceStreams: { [post]: ['B1', 'B2'] } }).success).toBe(true);
  expect(schema.safeParse({ posts: [post], postLicenceStreams: { [post]: ['ATC'] } }).success).toBe(false);
  expect(schema.safeParse({ posts: ['driver'], postLicenceStreams: { [post]: ['B1'] } }).success).toBe(false);
  expect(schema.safeParse({ posts: ['driver'], postLicenceStreams: { driver: ['B1'] } }).success).toBe(false);
  expect(schema.safeParse({ posts: ['driver'], postLicenceStreams: { bogus: ['B1'] } }).success).toBe(false);
});

it('rejects B1/B2 as a technical qualification on a new save or submission', () => {
  const values = { ...applicationFixture(), technical: { ...technicalFixture(), qualification: 'B1/B2' } };
  expect(draftSchema(config).safeParse(values).error?.issues[0]?.path).toEqual(['technical', 'qualification']);
  expect(submitSchema(config).safeParse(values).error?.issues[0]?.path).toEqual(['technical', 'qualification']);
});

it('accepts None alone and rejects a mixed choice or any institute on None', () => {
  const values = applicationFixture();
  for (const schema of [draft, submit]) {
    expect(schema.safeParse({ ...values, technical: { qualifications: [{ code: 'NONE' }] } }).success).toBe(true);
    expect(schema.safeParse({ ...values, technical: { qualifications: [
      { code: 'NONE' }, { code: 'B1', institute: 'Example' },
    ] } }).error?.issues).toContainEqual(expect.objectContaining({ path: ['technical', 'qualifications'] }));
    for (const institute of ['', 'Example']) {
      expect(schema.safeParse({ ...values, technical: { qualifications: [{ code: 'NONE', institute }] } }).success).toBe(false);
    }
    expect(schema.safeParse({ ...values, technical: { qualifications: [{ code: 'B1' }] } }).error?.issues)
      .toContainEqual(expect.objectContaining({ message: 'Enter the organization / institute.' }));
  }
});
