import { expect, it } from 'vitest';
import { deleteApplicantSchema } from './delete-applicant';
import { deleteReasonLabel, deleteReasons } from './delete-reasons';

const confirmCnic = '82303-8146000-1';

it('lists exactly the approved reasons in order', () => {
  expect(Object.values(deleteReasons)).toEqual([
    'Testing fee not paid', 'Testing fee not verified from bank', 'Fake banking slip', 'Other',
  ]);
});

it.each([
  ['FEE_NOT_PAID', undefined, 'Testing fee not paid'],
  ['FEE_NOT_VERIFIED', undefined, 'Testing fee not verified from bank'],
  ['FAKE_SLIP', undefined, 'Fake banking slip'],
  ['OTHER', '  Duplicate account made by mistake.  ', 'Other: Duplicate account made by mistake.'],
] as const)('accepts %s and records "%s"', (reasonCode, reasonText, label) => {
  const result = deleteApplicantSchema.safeParse({ reasonCode, reasonText, confirmCnic });
  expect(result.success).toBe(true);
  expect(deleteReasonLabel(result.data!.reasonCode, result.data!.reasonText)).toBe(label);
});

it.each([
  ['no reason', { confirmCnic }],
  ['OTHER without text', { reasonCode: 'OTHER', confirmCnic }],
  ['OTHER with short text', { reasonCode: 'OTHER', reasonText: ' too short ', confirmCnic }],
  ['OTHER with long text', { reasonCode: 'OTHER', reasonText: 'x'.repeat(501), confirmCnic }],
  ['text with a listed reason', { reasonCode: 'FEE_NOT_PAID', reasonText: 'Some extra explanation.', confirmCnic }],
  ['empty text with a listed reason', { reasonCode: 'FAKE_SLIP', reasonText: '', confirmCnic }],
  ['an unknown code', { reasonCode: 'DUPLICATE', confirmCnic }],
  ['the old free-text field', { reason: 'Candidate requested removal.', confirmCnic }],
])('rejects %s', (_, input) => {
  expect(deleteApplicantSchema.safeParse(input).success).toBe(false);
});
