/** Keep the corresponding SQL locks and document paths in sync with these prefixes. */
export const lockedFieldPaths = [
  'personal.fullName', 'personal.photo', 'personal.fatherName', 'personal.dateOfBirth',
  'personal.cnic', 'personal.gender',
  'personal.domicile',
  'posts', 'postLicenceStreams', 'testCenter', 'feePerPost', 'feeTotal', 'relevantQualification', 'relevantQualificationOther', 'academics.0',
  'technical.qualification', 'technical.speciality', 'technical.trainingInstitute', 'technical.certificate',
  'technical.licences', 'technical.none', 'technical.pcaa',
  'driving.licenceType', 'driving.front', 'driving.back',
  'declarationAccepted', 'declarationAcceptedAt', 'submittedAt', 'status',
  'voucher.id', 'voucher.voucherNo', 'voucher.applicationId', 'voucher.userId',
  'voucher.amount', 'voucher.feePerPost', 'voucher.posts', 'voucher.bankSnapshot',
  'voucher.issuedAt', 'voucher.dueDate', 'voucher.createdAt', 'voucher.status',
] as const;

export function isLockedPath(path: string) {
  const normalized = path.replace(/\[(\d+)\]/g, '.$1');
  return lockedFieldPaths.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}.`));
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

export function valueAtPath(value: unknown, path: string) {
  return path.split('.').reduce<unknown>((parent, part) => {
    if (Array.isArray(parent)) return parent[Number(part)];
    return record(parent) && Object.hasOwn(parent, part) ? parent[part] : undefined;
  }, value);
}

function compare(before: unknown, after: unknown, path: string, changed: string[]) {
  if (Object.is(before, after)) return;
  if (Array.isArray(before) && Array.isArray(after)) {
    if (before.length !== after.length) {
      changed.push(path);
      return;
    }
    before.forEach((item, index) => compare(item, after[index], `${path}.${index}`, changed));
    return;
  }
  if (record(before) && record(after)) {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      compare(Object.hasOwn(before, key) ? before[key] : undefined,
        Object.hasOwn(after, key) ? after[key] : undefined, path ? `${path}.${key}` : key, changed);
    }
    return;
  }
  changed.push(path);
}

export function diffLockedPaths(before: unknown, after: unknown): string[] {
  const changed: string[] = [];
  for (const path of lockedFieldPaths) compare(valueAtPath(before, path), valueAtPath(after, path), path, changed);
  return changed;
}

export function diffValuePaths(before: Record<string, unknown>, after: Record<string, unknown>) {
  const changed: string[] = [];
  compare(before, after, '', changed);
  return changed;
}
