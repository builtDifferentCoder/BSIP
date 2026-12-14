import { z } from 'zod';
import { cnicSchema } from '@/features/application/schema/cnic';
import { deleteReasonCodes, otherReasonMaxLength, otherReasonMinLength } from './delete-reasons';
import type { ApplicantStatus } from './status-colors';

export const deleteApplicantSchema = z.strictObject({
  reasonCode: z.enum(deleteReasonCodes, 'Choose a reason for deletion.'),
  reasonText: z.string().trim()
    .min(otherReasonMinLength, 'Enter at least ' + otherReasonMinLength + ' characters.')
    .max(otherReasonMaxLength, 'Enter at most ' + otherReasonMaxLength + ' characters.')
    .optional(),
  confirmCnic: cnicSchema,
}).superRefine((input, context) => {
  if (input.reasonCode === 'OTHER' && input.reasonText === undefined) {
    context.addIssue({ code: 'custom', path: ['reasonText'], message: 'Please specify the reason.' });
  }
  if (input.reasonCode !== 'OTHER' && input.reasonText !== undefined) {
    context.addIssue({ code: 'custom', path: ['reasonText'], message: 'A written reason is only used with Other.' });
  }
});

export const cnicMismatch = 'The CNIC you typed does not match this applicant.';

export function hasPaymentRecord(status: ApplicantStatus) {
  return status === 'unverified' || status === 'verified' || status === 'rejected';
}
