import { technicalQualificationCodes, type Qualification } from '../data/technical-qualifications';
import { legacyNmdQuota, nmdQuota } from '../data/quotas';
import { recoverDraftLicences } from './licence-drafts';

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function omit(data: Record<string, unknown>, keys: string[]) {
  return Object.fromEntries(Object.entries(data).filter(([key]) => !keys.includes(key)));
}

function hasData(data: Record<string, unknown>) {
  return Object.values(data).some((value) => typeof value === 'string' ? !!value.trim() : value != null);
}

export function recoverApplicationDraft<T extends Record<string, unknown>>(input: T): T {
  const data: Record<string, unknown> = { ...input };
  const personal = record(data.personal);
  if (personal.quota === legacyNmdQuota) data.personal = { ...personal, quota: nmdQuota };
  const technical = record(data.technical);
  if (data.technical && typeof data.technical === 'object' && !Array.isArray(data.technical)) {
    const clean = omit(technical, ['qualification', 'trainingInstitute', 'speciality', 'certificate', 'licences', 'none']);
    if (technical.pcaa) clean.pcaa = omit(record(technical.pcaa), ['photo', 'validUptoPhoto']);
    if (technical.qualifications === undefined && (technical.qualification || technical.licences || technical.none)) {
      const recovered = record(recoverDraftLicences(input).data.technical);
      const choice = technical.qualification ?? recovered.qualification;
      const code = choice === 'Equivalent/Military' || choice === 'Others' || choice === 'Equivalent' ? 'EQUIVALENT' :
        choice === 'ATC' ? 'ATS' : technicalQualificationCodes.find((entry) => entry === choice);
      const institute = technical.trainingInstitute ?? recovered.trainingInstitute;
      const speciality = technical.speciality ?? recovered.speciality;
      const row = (code: Qualification['code']): Qualification => ({
        code, institute: typeof institute === 'string' ? institute : '',
        ...(code === 'EQUIVALENT' && typeof speciality === 'string' && { speciality }),
      });
      clean.qualifications = code ? [row(code)] : choice === 'B1/B2' ? [row('B1'), row('B2')] : [];
    }
    data.technical = clean;
  }
  for (const key of ['atc', 'driving', 'documents']) {
    if (!data[key] || typeof data[key] !== 'object' || Array.isArray(data[key])) continue;
    data[key] = omit(record(data[key]), key === 'documents' ? ['experience'] : key === 'driving' ? ['front', 'back'] : ['certificate']);
  }
  for (const key of ['investigationExperience', 'courses', 'office']) {
    const rows = data[key];
    if (Array.isArray(rows)) data[key] = rows.map((row: unknown) => omit(record(row), ['certificate']));
  }
  const experience = record(data.techExperience);
  if (Array.isArray(experience.orgs)) {
    const orgs = experience.orgs.map((raw: unknown) => {
      const org = omit(record(raw), ['certificate', 'aircraft']);
      const aircraft: Record<string, unknown>[] = Array.isArray(record(raw).aircraft) ?
        (record(raw).aircraft as unknown[]).map(record).filter(hasData) : [];
      return { ...org, aircraft: aircraft.length ? aircraft : [{}] };
    }).filter(({ aircraft, ...org }) => hasData(org) || aircraft.some(hasData));
    data.techExperience = { ...experience, orgs: orgs.length ? orgs : [{ aircraft: [{}] }] };
  }
  return data as T;
}
