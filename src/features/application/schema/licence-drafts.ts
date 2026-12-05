import { postKeys, type PostKey } from '../data/posts';
import { requiredLicenceBlocks } from '../logic/derive';
import type { DraftValues } from './draft';

type LicenceRows = NonNullable<NonNullable<DraftValues['technical']>['licences']>;

export function licenceRowsFor(posts: readonly PostKey[], previous: LicenceRows = []): LicenceRows {
  const { shown } = requiredLicenceBlocks(posts);
  const rows = previous.filter(({ category }) => shown.includes(category));
  return [...rows, ...shown.filter((category) => !rows.some((row) => row.category === category))
    .map((category) => ({ category }))];
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/** Migrate saved drafts on read. Write requests still use the strict shared schema. */
export function recoverDraftLicences<T extends Record<string, unknown>>(values: T) {
  const technical = record(values.technical);
  const selected = Array.isArray(values.posts) ? values.posts : [];
  const { shown } = requiredLicenceBlocks(postKeys.filter((key) => selected.includes(key)));
  const indices = new Map<number, number>();
  const seen = new Set<unknown>();
  const licences = Array.isArray(technical.licences) ? technical.licences.flatMap((entry: unknown, index: number) => {
    const row = record(entry);
    const category = shown.find((category) => category === row.category);
    if (!category || seen.has(category)) return [];
    indices.set(index, indices.size);
    seen.add(category);
    const kept = { ...row };
    delete kept.speciality;
    return [kept];
  }) : undefined;
  const data = { ...values };
  if (values.technical) {
    const migrated = { ...technical };
    delete migrated.none;
    if (licences) migrated.licences = licences;
    Object.assign(data, { technical: migrated });
  }
  return { data, indices };
}
