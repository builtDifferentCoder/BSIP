import { postFor, type PostKey } from './posts';

export const licenceStreams = ['B1', 'B2'] as const;
export type LicenceStream = (typeof licenceStreams)[number];
export type PostLicenceStreams = Partial<Record<PostKey, LicenceStream[]>>;

export function requiresStreams(post: PostKey) {
  return postFor(post).licCat === 'B1/B2';
}

export function streamsFor(post: PostKey, stored: unknown) {
  if (!requiresStreams(post) || !stored || typeof stored !== 'object') return [];
  const choices: unknown = Object.hasOwn(stored, post) ? (stored as Record<string, unknown>)[post] : undefined;
  return licenceStreams.filter((stream) => Array.isArray(choices) && choices.includes(stream));
}

export function streamRequiredMessage(post: PostKey) {
  return `Select B1, B2 or both for ${postFor(post).label}`;
}

export function postLabel(post: PostKey, stored: unknown) {
  const streams = streamsFor(post, stored);
  return postFor(post).label + (streams.length ? ' — ' + streams.join(', ') : '');
}
