import { z } from 'zod';
import { cnicSchema } from '@/features/application/schema/cnic';
import { checkReasonText, reasonFields } from './reasons';
import type { ApplicantStatus } from './status-colors';

export const deleteApplicantSchema = z.strictObject({
  ...reasonFields,
  confirmCnic: cnicSchema,
}).superRefine(checkReasonText);

export const cnicMismatch = 'The CNIC you typed does not match this applicant.';

export function hasPaymentRecord(status: ApplicantStatus) {
  return status === 'unverified' || status === 'verified' || status === 'rejected';
}
