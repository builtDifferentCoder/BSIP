import { z } from 'zod';

export const isoDate = z.iso.date({ error: 'Enter a date in YYYY-MM-DD format.' });
export const cnicFormat = /^\d{13}$/;
export const mobileFormat = /^03\d{9}$/;

export function optionalEntry<S extends z.ZodType>(schema: S) {
  return z.preprocess(
    (value) => typeof value === 'string' ? value.trim() || undefined : value,
    schema.optional(),
  );
}

export function entry(max: number) {
  return optionalEntry(z.string().max(max, `Enter at most ${max} characters.`));
}

export function optionalNumber(schema: z.ZodNumber) {
  return optionalEntry(z.union([z.number(), z.string()]).pipe(z.coerce.number<string | number>()).pipe(schema));
}
