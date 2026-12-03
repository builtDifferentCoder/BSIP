import { z } from 'zod';
import type { ApplicationConfig } from '../config';
import { checkEligibility } from '../logic/eligibility';
import { draftSchema, type DraftValues } from './draft';

export function submitSchema(config: ApplicationConfig, submitted?: { testCentre?: string }) {
  return draftSchema(config, submitted?.testCentre).pipe(z.custom<DraftValues>().superRefine((values, ctx) => {
    const eligibility = checkEligibility(values, config);
    for (const item of [...eligibility.incomplete, ...eligibility.fails]) {
      if (submitted && !submitted.testCentre && item.path === 'testCenter') continue;
      const path = item.path.split('.').map((part) => /^\d+$/.test(part) ? Number(part) : part);
      ctx.addIssue({ code: 'custom', path, message: item.message });
    }
    if (!values.declarationAccepted) {
      ctx.addIssue({ code: 'custom', path: ['declarationAccepted'], message: 'Accept the declaration to submit your application.' });
    }
    values.academics?.forEach((row, index) => {
      if (index > 0 && row.level === 'Other' && !row.levelOther) {
        ctx.addIssue({ code: 'custom', path: ['academics', index, 'levelOther'], message: 'Specify the qualification level.' });
      }
    });
  }));
}
