import { expect, it } from 'vitest';
import { editableValues, restoreEditable, submittedPatch } from '../local-backup/editable';
import { isCurrentApplicationFile, isApplicationFilePath, isRetiredApplicationFilePath } from '../schema/file-fields';
import { withoutInactivePostFields } from '../schema/normalize';
import { applicationFixture, fileRef } from './fixtures';

it('keeps only the photograph and document bundle active', () => {
  expect(isApplicationFilePath('academics.0.certificate')).toBe(false);
  expect(isApplicationFilePath('courses.9.certificate')).toBe(false);
  expect(isApplicationFilePath('training.certificate')).toBe(false);
  expect(isCurrentApplicationFile('personal.photo')).toBe(true);
  expect(isCurrentApplicationFile('documents.bundle')).toBe(true);
  expect(isRetiredApplicationFilePath('technical.pcaa.photo')).toBe(true);
  expect(isCurrentApplicationFile('technical.certificate')).toBe(false);
  expect(isCurrentApplicationFile('driving.back')).toBe(false);
  expect(isCurrentApplicationFile('technical.pcaa.photo')).toBe(false);
  expect(isCurrentApplicationFile('techExperience.orgs.0.certificate')).toBe(false);
});

it('preserves visible file indexes for client errors while dropping inactive office evidence', () => {
  const values = applicationFixture('tech');
  values.office = [
    { name: 'Networking', level: 'Trained', certificate: fileRef('network') },
    { name: 'Other Software — 2nd', level: 'Trained', certificate: fileRef('software') },
  ];
  expect(isCurrentApplicationFile('office.0.certificate')).toBe(false);
  expect(isCurrentApplicationFile('office.1.certificate')).toBe(false);
  expect(withoutInactivePostFields(values, true).office).toEqual([{}, values.office[1]]);
  expect(withoutInactivePostFields(values).office).toEqual([values.office[1]]);
});

it('backs up only editable Card 3 fields and preserves all saved academic rows in updates', () => {
  const saved = applicationFixture('tech-driver');
  saved.academics!.push({ level: 'Matric', institute: 'Saved board', obtained: 800, total: 1100 });
  const updated = structuredClone(saved);
  updated.academics!.push({ level: 'Matric', obtained: 900, total: 1100 });
  updated.technical!.trainingInstitute = 'Updated training institute';
  const backup = editableValues(updated, saved.academics!.length);
  expect(backup.academics?.slice(0, 2)).toEqual([{}, {}]);
  expect(backup).not.toHaveProperty('technical');
  expect(backup).not.toHaveProperty('driving');
  // Older backups could contain edits to saved rows. Always restore the server prefix.
  backup.academics![1] = { level: 'Matric', institute: 'Stale local edit' };
  const restored = restoreEditable(saved, backup);
  expect(restored.academics).toEqual(updated.academics);
  expect(restored.technical).toEqual(saved.technical);
  expect(submittedPatch(restored).academics).toEqual(updated.academics);
  const concurrentlySaved = { ...saved, academics: [...saved.academics!, { level: 'Intermediate' as const }] };
  expect(restoreEditable(concurrentlySaved, backup, saved.academics!.length).academics).toEqual([
    ...concurrentlySaved.academics, updated.academics!.at(-1),
  ]);
});
