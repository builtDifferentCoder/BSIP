import { expect, it } from 'vitest';
import { editableValues, restoreEditable, submittedPatch } from '../local-backup/editable';
import { isActiveApplicationFile, isApplicationFilePath } from '../schema/file-fields';
import { withoutInactivePostFields } from '../schema/normalize';
import { applicationFixture, fileRef } from './fixtures';

it('uses the same upload paths for Card 3 activity and API validation', () => {
  expect(isApplicationFilePath('academics.99.certificate')).toBe(true);
  expect(isApplicationFilePath('academics.100.certificate')).toBe(false);
  expect(isApplicationFilePath('courses.9.certificate')).toBe(false);
  const values = applicationFixture('tech-driver');
  expect(isApplicationFilePath('training.certificate')).toBe(false);
  expect(isActiveApplicationFile('technical.licences.0.certificate', values)).toBe(true);
  expect(isActiveApplicationFile('driving.back', values)).toBe(true);
  expect(isActiveApplicationFile('technical.pcaa.photo', values)).toBe(false);
  values.technical = { none: true };
  expect(isActiveApplicationFile('technical.licences.0.certificate', values)).toBe(false);
  expect(isActiveApplicationFile('techExperience.orgs.0.certificate', values)).toBe(true);
});

it('preserves visible file indexes for client errors while dropping inactive office evidence', () => {
  const values = applicationFixture('tech');
  values.office = [
    { name: 'Networking', level: 'Trained', certificate: fileRef('network') },
    { name: 'Other Software — 2nd', level: 'Trained', certificate: fileRef('software') },
  ];
  expect(isActiveApplicationFile('office.0.certificate', values)).toBe(false);
  expect(isActiveApplicationFile('office.1.certificate', values)).toBe(true);
  expect(withoutInactivePostFields(values, true).office).toEqual([{}, values.office[1]]);
  expect(withoutInactivePostFields(values).office).toEqual([values.office[1]]);
});

it('backs up only editable Card 3 fields and preserves the first academic row in updates', () => {
  const saved = applicationFixture('tech-driver');
  const updated = structuredClone(saved);
  updated.academics!.push({ level: 'Matric', certificate: fileRef('extra') });
  updated.technical!.licences![0].institute = 'Updated training institute';
  const backup = editableValues(updated);
  expect(backup.academics?.[0]).toEqual({});
  expect(backup).not.toHaveProperty('technical');
  expect(backup).not.toHaveProperty('driving');
  const restored = restoreEditable(saved, backup);
  expect(restored.academics).toEqual(updated.academics);
  expect(restored.technical).toEqual(saved.technical);
  expect(submittedPatch(restored).academics).toEqual(updated.academics);
});
