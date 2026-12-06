import { z } from 'zod';
import type { ApplicationConfig } from '../config';
import { checkEligibility } from '../logic/eligibility';
import { draftSchema, type DraftValues } from './draft';

export function submitSchema(config: ApplicationConfig, submitted?: { testCentre?: string; legacyQualification?: boolean }) {
  return draftSchema(config, submitted?.testCentre, { allowIncompleteTechnical: true, allowMissingStreams: !!submitted, legacyQualification: submitted?.legacyQualification }).pipe(z.custom<DraftValues>().superRefine((values, ctx) => {
    const eligibility = checkEligibility(values, config, false, !!submitted);
    for (const item of [...eligibility.incomplete, ...eligibility.fails]) {
      if (submitted && !submitted.testCentre && item.path === 'testCenter') continue;
      // Domicile is locked after submission; older applications may hold free text.
      if (submitted && item.path === 'personal.domicile') continue;
      const path = item.path.split('.').map((part) => /^\d+$/.test(part) ? Number(part) : part);
      ctx.addIssue({ code: 'custom', path, message: item.message });
    }
    if (!values.declarationAccepted) {
      ctx.addIssue({ code: 'custom', path: ['declarationAccepted'], message: 'Accept the declaration to submit your application.' });
    }
  }));
}
