import { recoverApplicationDraft } from '../schema/draft-recovery';
import { recoverDraftLicences, recoveredLicenceFilePath } from '../schema/licence-drafts';
import { expect, it } from 'vitest';
import { migrateSavedForm, migratedTechnicalCertificatePath } from '../migrate-form-2026-12-04';
import { isRetiredApplicationFilePath } from '../schema/file-fields';

it('migrates old submissions without erasing archived data or inventing training evidence', () => {
  const original = {
    personal: { address: { houseNo: '12', streetNo: '4', province: 'Punjab', city: 'lahore', district: 'Lahore', tehsil: 'Model Town' },
      cnicFront: { publicId: 'audit' } },
    technical: { qualification: 'B1', trainingInstitute: 'Training Institute' },
    academics: [{ grade: '3.45', total: 4, percentage: 90 }],
    testCenter: 'Lahore',
    documents: { degrees: [{ publicId: 'older-degree' }] },
  };
  const result = migrateSavedForm(original, true, 'Lahore');
  expect(result.centre).toBe('lahore');
  expect(result.data).toEqual({
    legacy: true,
    personal: { address: { permanentAddress: 'House 12, Street 4', tehsil: 'Model Town', province: 'Punjab',
      city: 'Lahore', district: 'Lahore', sameAsPermanent: true, temporaryAddress: 'House 12, Street 4, Model Town, Lahore, Lahore, Punjab' } },
    technical: { licences: [{ category: 'B1', institute: 'Training Institute', supervisor: '', from: null, to: null }] },
    academics: [{ obtained: 3.45, total: 4 }],
    testCenter: 'lahore',
    documents: {},
  });
  expect(migrateSavedForm(result.data, true, result.centre).changes).toEqual([]);
  expect(original.technical.qualification).toBe('B1');
  expect(migratedTechnicalCertificatePath('technical.certificate', result.data)).toBe('technical.licences.0.certificate');
  expect(isRetiredApplicationFilePath('personal.cnicFront')).toBe(true);
  expect(isRetiredApplicationFilePath('academics[0].certificate')).toBe(true);
  expect(isRetiredApplicationFilePath('personal.photo')).toBe(false);
});

it('clears ambiguous draft centres, preserves legacy labels and moves unknown cities to Other', () => {
  // Okara is no longer a test centre (divisional centres since 7 Dec 2026).
  const original = { testCenter: 'Okara', technical: { qualification: 'None' },
    personal: { address: { city: 'Small town', province: 'Sindh', temporaryAddress: 'Keep this' } } };
  const draft = migrateSavedForm(original, false);
  expect(draft.centre).toBeNull();
  expect(draft.data).not.toHaveProperty('testCenter');
  expect(draft.data).toMatchObject({ personal: { address: { city: 'Other', cityOther: 'Small town', temporaryAddress: 'Keep this' } },
    technical: { none: true } });
  expect(migrateSavedForm(original, true, 'Okara').data).toMatchObject({ legacy: true, testCenter: 'Okara' });
  expect(migrateSavedForm(draft.data, false).changes).toEqual([]);
});

it('recovers single-choice draft qualifications and keeps only the first certificate slot', () => {
  const first = { category: 'B1', institute: 'First institute', certificate: { publicId: 'first' }, supervisor: 'Old', from: '2024-01-01' };
  const second = { category: 'B2', institute: 'Second institute', certificate: { publicId: 'second' } };
  const recovered = recoverDraftLicences({ technical: { licences: [first, second] } });
  expect(recovered.data.technical).toEqual({
    trainingInstitute: 'First institute', certificate: { publicId: 'first' },
  });
  expect(recoveredLicenceFilePath('technical.licences.0.certificate', recovered)).toBe('technical.certificate');
  expect(recoveredLicenceFilePath('technical.licences.1.certificate', recovered)).toBeUndefined();
  for (const [old, qualification, speciality] of [
    ['B1', 'B1', undefined], ['B2', 'B2', undefined], ['ATC', 'Others', 'ATC'],
    ['Equivalent', 'Equivalent/Military', 'Airframe'], ['Others', 'Others', 'Airframe'], ['None', 'None', undefined],
  ]) {
    const legacy = recoverDraftLicences({ technical: { licences: [{ category: old, speciality: 'Airframe' }] } });
    expect(legacy.data.technical).toEqual(speciality ? { qualification, speciality } : { qualification });
  }
});

it('recovers older draft choices and strips retired references without moving the investigation data', () => {
  const file = { publicId: 'obsolete' };
  const result = recoverApplicationDraft({
    technical: { qualification: 'Equivalent/Military', speciality: 'Airframe', trainingInstitute: 'School',
      certificate: file, pcaa: { holder: true, photo: file } },
    techExperience: { orgs: [{ certificate: [file] }, { name: 'Organisation', aircraft: [{}, { years: 2 }] }] },
    investigationExperience: [{ institute: 'Authority', certificate: file }],
    driving: { licenceType: 'LTV', front: file, back: file },
    documents: { experience: [file] },
  });
  expect(result).toEqual({
    technical: { qualifications: [{ code: 'EQUIVALENT', institute: 'School', speciality: 'Airframe' }], pcaa: { holder: true } },
    techExperience: { orgs: [{ name: 'Organisation', aircraft: [{ years: 2 }] }] },
    investigationExperience: [{ institute: 'Authority' }], driving: { licenceType: 'LTV' }, documents: {},
  });
  expect(recoverApplicationDraft({ technical: { qualification: 'None' } }).technical).toEqual({ qualifications: [] });
});
