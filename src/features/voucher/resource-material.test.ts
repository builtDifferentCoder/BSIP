import { expect, it } from 'vitest';
import { resourceMaterialLinks } from './resource-material';

const urls = { technical: 'https://example.invalid/technical', nontechnical: 'https://example.invalid/nontechnical' };

it('selects the technical folder for the Technical posts group, including medical and human factors', () => {
  expect(resourceMaterialLinks('verified', ['tech-supt', 'medical-asst', 'hf-asst'], urls)).toEqual([
    { href: urls.technical, label: 'Download resource material' },
  ]);
});

it('selects the non-technical folder for non-technical posts', () => {
  expect(resourceMaterialLinks('verified', ['it-asst', 'driver'], urls)).toEqual([
    { href: urls.nontechnical, label: 'Download resource material' },
  ]);
});

it('labels both folders for mixed selections and hides an unconfigured folder', () => {
  const technicalLink = { href: urls.technical, label: 'Resource material — Technical posts' };
  expect(resourceMaterialLinks('verified', ['tech-supt', 'udc'], urls)).toEqual([
    technicalLink,
    { href: urls.nontechnical, label: 'Resource material — Non-technical posts' },
  ]);
  expect(resourceMaterialLinks('verified', ['tech-supt', 'udc'], { technical: urls.technical })).toEqual([technicalLink]);
});

it.each(['pending', 'unverified', 'rejected'] as const)('hides both folders for a %s voucher', (status) => {
  expect(resourceMaterialLinks(status, ['tech-supt', 'udc'], urls)).toEqual([]);
});
