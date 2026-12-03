import { z } from 'zod';

export const statsQueryParams = z.object({
  range: z.enum(['7d', '30d', 'all']).default('30d'),
  granularity: z.enum(['day', 'week']).optional(),
}).transform(({ range, granularity }) => ({
  range, granularity: granularity ?? (range === 'all' ? 'week' : 'day'),
}));

export type StatsQuery = z.output<typeof statsQueryParams>;
