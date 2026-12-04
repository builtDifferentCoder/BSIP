import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { statusColors } from '../status-colors';
import { chartTheme } from './theme';

it('keeps the dashboard and status palette aligned with the sample', () => {
  expect(chartTheme).toEqual({
    series: 'var(--brand-green)', hover: 'var(--brand-gold)', grid: 'var(--sample-table-border)', tick: 'var(--sample-hint)',
    tickSize: 12, barRadius: 2, animationMs: 0,
  });
  const css = readFileSync('src/app/globals.css', 'utf8');
  const color = (token: string) => css.match(new RegExp(token.slice(4, -1) + ': (#[0-9a-fA-F]+);'))?.[1];
  expect([color(chartTheme.series), color(chartTheme.hover)]).toEqual(['#006017', '#F5BA14']);
  expect(Object.values(statusColors).map((status) => [color(status.color), color(status.text)])).toEqual([
    ['#C9CFCA', '#0D2814'], ['#F5BA14', '#0D2814'], ['#C2410C', '#FFFFFF'], ['#003912', '#FFFFFF'], ['#b3261e', '#FFFFFF'],
  ]);
});
