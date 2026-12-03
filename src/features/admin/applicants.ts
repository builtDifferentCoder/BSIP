import { z } from 'zod';
import { postKeys } from '@/features/application/data/posts';
import { applicantStatuses } from './status-colors';

export const applicantQuery = z.object({
  status: z.enum(['all', ...applicantStatuses]).default('all'),
  q: z.string().trim().max(200).optional(),
  post: z.enum(postKeys).optional(),
  centre: z.string().trim().max(120).optional(),
  province: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sort: z.enum(['newest', 'oldest_receipt', 'name']).optional(),
  view: z.enum(['tiles', 'table']).optional(),
}).transform((input) => {
  const view = input.view ?? (input.status === 'unverified' ? 'tiles' : 'table');
  return {
    ...input, view, pageSize: view === 'tiles' ? 10 : input.pageSize,
    sort: input.sort ?? (input.status === 'unverified' ? 'oldest_receipt' : 'newest'),
  };
});

export type ApplicantQuery = z.output<typeof applicantQuery>;

export function escapeSearch(value: string) {
  return '%' + value.replace(/[\\%_]/g, '\\$&') + '%';
}

export function receiptChecks(input: {
  amount: number; paidAmount: number; issueDate: string; paidOn: string;
  uploadedAt: number; now: number; uniqueReference: boolean;
}) {
  return {
    amountMatches: input.paidAmount >= input.amount,
    dateMatches: input.paidOn >= input.issueDate,
    uniqueReference: input.uniqueReference,
    elapsedDays: Math.max(0, Math.floor((input.now - input.uploadedAt) / 86_400_000)),
  };
}
