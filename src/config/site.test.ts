import { expect, it } from 'vitest';
import { formatClosingDate } from './site';

it('formats the home-page closing date in a fixed calendar time zone', () => {
  expect(formatClosingDate('2026-12-22')).toBe('Dec 22, 2026');
  expect(formatClosingDate('')).toBe('To be announced');
});
