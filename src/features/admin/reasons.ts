import { z } from 'zod';

/** Reasons staff can give for rejecting a payment or deleting an applicant, in the order both dialogs list them. */
export const staffReasons = {
  FEE_NOT_PAID: 'Testing fee not paid',
  FEE_NOT_VERIFIED: 'Testing fee not verified from bank',
  FAKE_SLIP: 'Fake banking slip',
  OTHER: 'Other',
} as const;

export type ReasonCode = keyof typeof staffReasons;
export const reasonCodes = Object.keys(staffReasons) as [ReasonCode, ...ReasonCode[]];
export const otherReasonMinLength = 10;
export const otherReasonMaxLength = 500;

type ReasonInput = { reasonCode: ReasonCode; reasonText?: string };

export const reasonFields = {
  reasonCode: z.enum(reasonCodes, 'Choose a reason.'),
  reasonText: z.string().trim()
    .min(otherReasonMinLength, 'Enter at least ' + otherReasonMinLength + ' characters.')
    .max(otherReasonMaxLength, 'Enter at most ' + otherReasonMaxLength + ' characters.')
    .optional(),
};

/** Written text is required with Other and not allowed with the listed reasons. */
export function checkReasonText(input: ReasonInput, context: z.RefinementCtx) {
  if (input.reasonCode === 'OTHER' && input.reasonText === undefined) {
    context.addIssue({ code: 'custom', path: ['reasonText'], message: 'Please specify the reason.' });
  }
  if (input.reasonCode !== 'OTHER' && input.reasonText !== undefined) {
    context.addIssue({ code: 'custom', path: ['reasonText'], message: 'A written reason is only used with Other.' });
  }
}

/** The reason recorded when an applicant is deleted: the option label, or "Other: …" with the staff member's text. */
export function deleteReasonLabel({ reasonCode, reasonText }: ReasonInput) {
  return reasonCode === 'OTHER' ? staffReasons.OTHER + ': ' + (reasonText ?? '') : staffReasons[reasonCode];
}

/** The reason the candidate sees after a rejection: the option label, or only the staff member's text. */
export function rejectionReasonLabel({ reasonCode, reasonText }: ReasonInput) {
  return reasonCode === 'OTHER' && reasonText ? reasonText : staffReasons[reasonCode];
}
