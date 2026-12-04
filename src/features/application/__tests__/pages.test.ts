import { expect, it } from 'vitest';
import { pageSchemas } from '../schema/pages';
import { stepForField } from '../steps';
import { applicationFixture, config } from './fixtures';

const pages = pageSchemas(config);

it('validates each page independently and keeps the review declaration requirement', () => {
  const values = applicationFixture();
  expect(pages.personal.safeParse({ personal: values.personal }).success).toBe(true);
  expect(pages.personal.safeParse({ personal: { ...values.personal, photo: undefined } }).error?.issues[0]?.path)
    .toEqual(['personal', 'photo']);
  expect(pages.posts.safeParse({ posts: values.posts, testCenter: values.testCenter, personal: { cnic: 'invalid' } }).success).toBe(true);
  expect(pages.requirements.safeParse({ ...values, documents: { invalid: true } }).success).toBe(true);
  expect(pages.documents.safeParse({}).success).toBe(true);
  expect(pages.review.safeParse({ ...values, declarationAccepted: false }).success).toBe(false);
});

it('maps indexed evidence and review issues to the field page', () => {
  expect(stepForField('technical.licences.1.supervisor')).toBe('requirements');
  expect(stepForField('personal.address.cityOther')).toBe('personal');
  expect(stepForField('testCenter')).toBe('posts');
  expect(stepForField('documents.experience')).toBe('documents');
  expect(stepForField('declarationAccepted')).toBe('review');
});
