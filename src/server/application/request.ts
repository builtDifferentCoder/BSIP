import { z } from 'zod';

const version = z.number().int().nonnegative().nullable();
export const applicationWriteSchema = z.strictObject({
  values: z.record(z.string(), z.unknown()),
  version: version.optional(),
  // Accept stale client UI totals for compatibility. Only the server computes the fee.
  feeTotal: z.unknown().optional(),
  feePerPost: z.unknown().optional(),
});

export const draftWriteSchema = applicationWriteSchema.extend({ version });

export const signUploadSchema = z.strictObject({
  fieldPath: z.string().trim().min(1).max(150),
  originalFilename: z.string().trim().min(1).max(255),
  contentType: z.string().trim().min(1).max(100),
  bytes: z.number().int().positive(),
});
