import { z } from 'zod';
import { cnicSchema } from '@/features/application/schema/cnic';
import type { ApplicantStatus } from './status-colors';

export const deleteApplicantSchema = z.strictObject({
  reason: z.string().trim().min(10, 'Enter at least 10 characters.').max(500, 'Enter at most 500 characters.'),
  confirmCnic: cnicSchema,
});

export const cnicMismatch = 'The CNIC you typed does not match this applicant.';

export function hasPaymentRecord(status: ApplicantStatus) {
  return status === 'unverified' || status === 'verified' || status === 'rejected';
}
