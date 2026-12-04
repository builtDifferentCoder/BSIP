import { expect, it } from 'vitest';
import { statusColors } from '../status-colors';
import { chartTheme } from './theme';

it('keeps the dashboard and status palette aligned with the sample', () => {
  expect(chartTheme).toEqual({
    series: '#1F3B73', hover: '#D4AF37', grid: '#CCCCCC', tick: '#555555',
    tickSize: 12, barRadius: 2, animationMs: 0,
  });
  expect(Object.values(statusColors).map(({ color }) => color))
    .toEqual(['#9AA3B5', '#B58900', '#1F3B73', '#2E7D32', '#B3261E']);
});
