import { expect, it } from 'vitest';
import { blockedPostLicence } from './post-licences';

it.each<[Array<string | undefined>, string | null]>([
  [[], null],
  [['B1/B2', 'ATC', undefined], null],
  [['B1', 'B1', 'B1/B2', undefined], 'B2'],
  [['B1/B2', 'B2', 'B2', 'ATC'], 'B1'],
  [['B1', 'B2'], 'conflict'],
  [['B2', 'B1/B2', 'B1'], 'conflict'],
])('finds the blocked licence for %j', (categories, expected) => {
  expect(blockedPostLicence(categories)).toBe(expected);
});
