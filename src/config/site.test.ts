import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { formatClosingDate } from './site';

it('formats the home-page closing date in a fixed calendar time zone', () => {
  expect(formatClosingDate('2026-12-31')).toBe('Dec 31, 2026');
  expect(formatClosingDate('')).toBe('To be announced');
});

it.each(['UTC', 'Asia/Karachi'])('shows the default closing date on the homepage and in the terms in %s', (timezone) => {
  const output = execFileSync(process.execPath, ['--import', 'tsx', '-e', `
    const { site } = require('./src/config/site.ts');
    const { termsFor } = require('./src/features/application/data/terms.ts');
    console.log(JSON.stringify({
      date: site.closingDateLabel,
      terms: termsFor().sections.find(({ heading }) => heading === 'Last date').paragraphs[0],
    }));
  `], { encoding: 'utf8', env: { ...process.env, TZ: timezone, NEXT_PUBLIC_CLOSING_DATE: undefined } });
  expect(JSON.parse(output)).toEqual({
    date: 'Dec 31, 2026',
    terms: 'The last date for submission of applications is (Thursday) 31st December, 2026.',
  });
}, 30_000);
