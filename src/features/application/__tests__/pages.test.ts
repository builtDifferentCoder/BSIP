import { expect, it } from 'vitest';
import { pageSchemas } from '../schema/pages';
import { activeSteps, stepForField } from '../steps';
import { applicationFixture, config } from './fixtures';

const pages = pageSchemas(config);

it('validates each page independently and keeps the review declaration requirement', () => {
  const values = applicationFixture();
  expect(pages.personal.safeParse({ personal: values.personal }).success).toBe(true);
  expect(pages.personal.safeParse({ personal: { ...values.personal, photo: undefined } }).error?.issues[0]?.path)
    .toEqual(['personal', 'photo']);
  expect(pages.posts.safeParse({ posts: values.posts, testCenter: values.testCenter, personal: { cnic: 'invalid' } }).success).toBe(true);
  expect(pages.requirements.safeParse({ ...values, documents: { invalid: true } }).success).toBe(true);
  expect(pages.documents.safeParse({}).error?.issues[0]?.path).toEqual(['documents', 'bundle']);
  expect(pages.documents.safeParse({ documents: values.documents }).success).toBe(true);
  expect(pages.investigation.safeParse({ investigationExperience: [{ years: 3, institute: 'Authority' }] }).success).toBe(true);
  expect(pages.review.safeParse({ ...values, declarationAccepted: false }).success).toBe(false);
});

it('maps indexed evidence and review issues to the field page', () => {
  expect(stepForField('technical.speciality')).toBe('requirements');
  expect(stepForField('personal.address.cityOther')).toBe('personal');
  expect(stepForField('testCenter')).toBe('posts');
  expect(stepForField('documents.bundle')).toBe('documents');
  expect(stepForField('declarationAccepted')).toBe('review');
});

it('includes the investigation page only for technical selections and derives step numbers', () => {
  expect(activeSteps(['tech-supt'])).toEqual(['personal', 'posts', 'requirements', 'investigation', 'documents', 'review']);
  expect(activeSteps(['driver'])).toEqual(['personal', 'posts', 'requirements', 'documents', 'review']);
  expect(activeSteps(['udc', 'tech-supt']).indexOf('documents') + 1).toBe(5);
  expect(activeSteps(['medical-asst']).indexOf('documents') + 1).toBe(4);
  expect(stepForField('investigationExperience.0.years')).toBe('investigation');
});
