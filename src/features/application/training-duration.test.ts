import { expect, it } from 'vitest';
import { trainingDateError, trainingDuration } from './training-duration';

it.each([
  ['2025-05-02', '', 'future-start'],
  ['2025-05-02', '2025-05-03', 'future-start'],
  ['2025-05-01', '2025-04-30', 'date-order'],
  ['2025-05-01', '2025-05-01', null],
  ['2025-05-01', '2025-05-02', null],
])('validates training dates %s through %s against today', (from, to, expected) => {
  expect(trainingDateError(Date.parse(from), Date.parse(to), Date.parse('2025-05-01'))).toBe(expected);
});

it.each([
  ['2024-01-01', '2025-03-05', '1 year, 2 months, 4 days'],
  ['2024-01-31', '2024-02-29', '1 month'],
  ['2024-02-29', '2025-02-28', '1 year'],
  ['2025-05-01', '2025-05-02', '1 day'],
  ['2025-05-01', '2025-05-01', '0 days'],
  ['2025-05-02', '2025-05-01', null],
  ['', '2025-05-01', null],
])('calculates the training duration from %s through %s', (from, to, expected) => {
  expect(trainingDuration(Date.parse(from), Date.parse(to))).toBe(expected);
});
