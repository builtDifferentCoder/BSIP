import { z } from 'zod';

export const rejectionReasonMaxLength = 500;
export const rejectVoucherSchema = z.strictObject({
  rejectionReason: z.string().trim()
    .min(10, 'Enter a reason for rejection with at least 10 characters.')
    .max(rejectionReasonMaxLength, 'Use at most 500 characters.'),
});
