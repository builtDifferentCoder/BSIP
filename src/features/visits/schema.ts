import { z } from 'zod';

/** A null count means the counter is unavailable and the homepage hides it. */
export const visitCountSchema = z.object({ count: z.number().int().nonnegative().nullable() });
export type VisitCount = z.output<typeof visitCountSchema>;
