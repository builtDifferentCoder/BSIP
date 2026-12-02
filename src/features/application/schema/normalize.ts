import type { ApplicationConfig } from '../config';
import { ageParts } from '../logic/age';
import { officeRowsFor, otherQualificationValue, totalFee, visibleBlocks } from '../logic/derive';
import { percentage, totalExperience, totalInvestigationExperience, totalTechnicalExperience, yearsFromRange } from '../logic/experience';
import type { DraftValues } from './draft';

/** Return a request-compatible copy, retaining its original order for submitted locks. */
export function normalizeForPosts(values: DraftValues): DraftValues {
  const normalized = structuredClone(values);
  const posts = normalized.posts ?? [];
  const visible = visibleBlocks(posts);

  if (!visible.technical) {
    delete normalized.technical;
    delete normalized.techExperience;
    delete normalized.atc;
    delete normalized.investigationExperience;
    delete normalized.courses;
    delete normalized.additionalInformation;
  } else if (normalized.technical) {
    const technical = normalized.technical;
    if (!technical.qualification || technical.qualification === 'None') {
      delete technical.trainingInstitute;
      delete technical.supervisor;
      delete technical.trainingFrom;
      delete technical.trainingTo;
      delete technical.certificate;
    }
    if (!technical.pcaa?.holder) {
      if (technical.pcaa) technical.pcaa = { holder: technical.pcaa.holder };
    } else if (!technical.pcaa.valid) {
      delete technical.pcaa.photo;
      delete technical.pcaa.validUptoPhoto;
    }
  }
  if (!visible.driver) delete normalized.driving;
  if (!visible.experience) delete normalized.experience;
  if (!visible.office) delete normalized.office;
  else if (normalized.office) {
    const rows: readonly string[] = officeRowsFor(posts);
    normalized.office = normalized.office.filter((row) => row.name && rows.includes(row.name));
  }
  if (normalized.relevantQualification !== otherQualificationValue) delete normalized.relevantQualificationOther;
  const address = normalized.personal?.address;
  if (address && address.district !== 'Other') delete address.districtOther;
  normalized.academics?.forEach((row, index) => {
    if (index === 0) delete row.level;
    if (row.level !== 'Other') delete row.levelOther;
    row.percentage = percentage(row.obtained, row.total);
  });
  normalized.experience?.forEach((row) => {
    row.years = yearsFromRange(row.from, row.to) ?? row.years;
  });
  return normalized;
}

/** Derived read model. The strict write schemas do not accept these totals. */
export function deriveApplicationTotals(values: DraftValues, config: ApplicationConfig) {
  const normalized = normalizeForPosts(values);
  return {
    age: ageParts(normalized.personal?.dateOfBirth, config),
    technicalExperience: totalTechnicalExperience(normalized.techExperience?.orgs),
    investigationExperience: totalInvestigationExperience(normalized.investigationExperience),
    experience: totalExperience(normalized.experience),
    feeTotal: totalFee(normalized.posts ?? [], config.feePerPost),
  };
}
