import { expect, it } from 'vitest';
import { canChangeTestCentre, diffLockedPaths, diffValuePaths, isLockedPath, lockedFieldPaths } from '../locked-fields';
import { applicationFixture, fileRef } from './fixtures';

it('recognizes static exact and nested locks', () => {
  expect(lockedFieldPaths.every(isLockedPath)).toBe(true);
  expect(isLockedPath('personal.photo.key')).toBe(true);
  expect(isLockedPath('technical.pcaa.holder')).toBe(true);
  expect(isLockedPath('postLicenceStreams.tech-asst-oproom.0')).toBe(true);
  expect(isLockedPath('technical.licences[1].certificate')).toBe(false);
  expect(isLockedPath('technical.licences.0.supervisor')).toBe(true);
  expect(isLockedPath('technical.none')).toBe(true);
  for (const field of ['qualification', 'speciality', 'trainingInstitute', 'qualifications.0.institute']) {
    expect(isLockedPath('technical.' + field)).toBe(true);
  }
  expect(isLockedPath('posts[1]')).toBe(true);
  for (const field of ['religion', 'disability', 'quota']) expect(isLockedPath('personal.' + field)).toBe(true);
  for (const path of [
    'academics[0].obtained', 'academics.1.obtained', 'personal.mobile', 'personal.address', 'personal.photoBackup',
    'voucher.receiptKey', 'voucher.verifiedAt', 'testCenter', 'documents.bundle', 'driving.front', 'technical.pcaa.photo',
  ]) expect(isLockedPath(path)).toBe(false);
});

it('finds modified leaf fields and reordered posts without flagging editable values', () => {
  const before = applicationFixture('tech-driver');
  const after = structuredClone(before);
  after.personal = { ...after.personal, cnic: '1234512345672', mobile: '03021234567',
    photo: { ...fileRef('photo'), key: 'different' } };
  after.posts?.reverse();
  expect(diffLockedPaths(before, after)).toEqual([
    'personal.photo.key', 'personal.cnic', 'posts.0', 'posts.1',
  ]);
  expect(diffLockedPaths(before, structuredClone(before))).toEqual([]);
});

it('finds addition, removal and array length changes while comparing plain records by value', () => {
  expect(diffLockedPaths({}, { personal: { photo: fileRef() }, academics: [{ obtained: 90 }] }))
    .toEqual(['personal.photo']);
  expect(diffLockedPaths({ posts: ['udc'], voucher: { dueDate: '2026-05-12' } }, { posts: [] }))
    .toEqual(['posts', 'voucher.dueDate']);
  expect(diffLockedPaths(
    { voucher: { bankSnapshot: { bank: 'Example', branch: 'Main' } } },
    { voucher: { bankSnapshot: { branch: 'Main', bank: 'Example' } } },
  )).toEqual([]);
  expect(diffLockedPaths({ technical: { pcaa: { valid: true } } },
    { technical: { pcaa: { valid: true, number: 'A1' } } })).toEqual(['technical.pcaa.number']);
  expect(diffLockedPaths({ personal: { photo: { format: 'png', bytes: 2 } } },
    { personal: { photo: { format: 'png' } } })).toEqual(['personal.photo.bytes']);
});

it('locks saved academic rows in order while allowing new rows at the end', () => {
  const first = { institute: 'First' };
  const second = { institute: 'Second' };
  const saved = { academics: [first, second] };
  expect(diffLockedPaths(saved, { academics: [first, second, { institute: 'Third' }] })).toEqual([]);
  expect(diffLockedPaths(saved, { academics: [first, { institute: 'Edited' }] })).toEqual(['academics.1.institute']);
  expect(diffLockedPaths(saved, { academics: [first] })).toEqual(['academics.1']);
  expect(diffLockedPaths(saved, { academics: [second, first] })).toEqual(['academics.0.institute', 'academics.1.institute']);
  expect(diffLockedPaths(saved, { academics: null })).toEqual(['academics.0', 'academics.1']);
});

it('reports editable value changes for the submitted audit log', () => {
  expect(diffValuePaths(
    { personal: { mobile: '03021234567' }, experience: [], testCenter: 'Lahore' },
    { personal: { mobile: '03021234568' }, experience: [{ years: 1 }], testCenter: 'Lahore', address: 'Street 1' },
  )).toEqual(['personal.mobile', 'experience', 'address']);
});

it('allows test centre changes through the closing date inclusive', () => {
  expect(canChangeTestCentre('2026-12-30', '2026-12-31')).toBe(true);
  expect(canChangeTestCentre('2026-12-31', '2026-12-31')).toBe(true);
  expect(canChangeTestCentre('2027-01-01', '2026-12-31')).toBe(false);
  expect(canChangeTestCentre('2026-12-23')).toBe(true);
});
