import { z } from 'zod';
import type { ApplicationConfig } from '../config';
import { checkEligibility } from '../logic/eligibility';
import { stepFields, stepForField, type EditableStep } from '../steps';
import { isoDate } from './common';
import { draftSchema, type DraftValues } from './draft';
import { submitSchema } from './submit';

export function pageSchemas(config: ApplicationConfig) {
  const draft = draftSchema(config, undefined, { allowIncompleteLicences: true });
  function page(step: EditableStep) {
    return z.preprocess((input) => {
      if (!input || typeof input !== 'object') return input;
      const values = input as Record<string, unknown>;
      const fields = Object.fromEntries(stepFields[step].filter((key) => key in values).map((key) => [key, values[key]]));
      if (step === 'requirements') {
        fields.posts = values.posts;
        const birth = isoDate.safeParse((values.personal as DraftValues['personal'])?.dateOfBirth);
        if (birth.success) fields.personal = { dateOfBirth: birth.data };
      }
      return fields;
    }, draft.pipe(z.custom<DraftValues>().superRefine((values, ctx) => {
      const eligibility = checkEligibility(values, config, step === 'personal');
      for (const { path, message } of [...eligibility.incomplete, ...eligibility.fails]) {
        if (stepForField(path) !== step) continue;
        ctx.addIssue({ code: 'custom', message, path: path.split('.').map((part) => /^\d+$/.test(part) ? Number(part) : part) });
      }
    })));
  }
  return {
    personal: page('personal'), posts: page('posts'), requirements: page('requirements'),
    documents: page('documents'), review: submitSchema(config),
  };
}
