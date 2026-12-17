import { z } from 'zod';
import { technicalPost, type PostKey } from '@/features/application/data/posts';

export const statsQueryParams = z.object({
  range: z.enum(['7d', '30d', 'all']).default('30d'),
  granularity: z.enum(['day', 'week']).optional(),
}).transform(({ range, granularity }) => ({
  range, granularity: granularity ?? (range === 'all' ? 'week' : 'day'),
}));

export type StatsQuery = z.output<typeof statsQueryParams>;

export function postStatsGroups<T extends { key: PostKey; count: number; receipts: number; seats: number }>(posts: readonly T[]) {
  return ([
    { technical: true, label: 'Technical' },
    { technical: false, label: 'Non-technical' },
  ] as const).map(({ technical, label }) => {
    const rows = posts.filter(({ key }) => technicalPost(key) === technical);
    return {
      label, title: 'Applications per post — ' + label, rows,
      count: rows.reduce((total, row) => total + row.count, 0),
      receipts: rows.reduce((total, row) => total + row.receipts, 0),
      seats: rows.reduce((total, row) => total + row.seats, 0),
    };
  });
}

export const postReceiptLegend = '15 (9) = 15 applications, 9 with a payment receipt uploaded (rejected receipts not counted).';

export function postCountLabel({ count, receipts }: { count: number; receipts: number }) {
  return `${count} (${receipts})`;
}

export function postStreamCounts(streams?: { B1: number; B2: number }) {
  return streams ? `B1 (${streams.B1}), B2 (${streams.B2})` : '';
}

export function statsTiles(totals: { registered: number; submitted: number; unverified: number; verified: number }) {
  return [
    ['Registered users', totals.registered], ['Submitted applications', totals.submitted],
    ['Waiting for verification', totals.unverified], ['Verified', totals.verified],
  ] as const;
}
