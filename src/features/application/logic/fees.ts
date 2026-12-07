import type { PostLicenceStreams } from '../data/post-streams';
import type { PostKey } from '../data/posts';
import { postQualificationCategories } from '../data/technical-qualifications';

export const feeCategories = ['B1', 'B2', 'ATS', 'Medical', 'Human Factors', 'Assistant', 'UDC', 'Steno Typist', 'IT', 'Driver'] as const;
type FeeCategory = typeof feeCategories[number];

export function feeBreakdown(posts: readonly PostKey[], fee: number, streams?: PostLicenceStreams) {
  const categories = new Map<FeeCategory, PostKey[]>();
  for (const post of new Set(posts)) {
    for (const category of postQualificationCategories(post, streams)) {
      let name: FeeCategory;
      switch (category) {
        case 'B1': case 'B2': case 'ATS': name = category; break;
        case 'MED': name = 'Medical'; break;
        case 'HF': name = 'Human Factors'; break;
        default: {
          const labels: Partial<Record<PostKey, FeeCategory>> = {
            assistant: 'Assistant', udc: 'UDC', steno: 'Steno Typist', 'it-asst': 'IT', driver: 'Driver',
          };
          const label = labels[post];
          if (!label) continue;
          name = label;
        }
      }
      const keys = categories.get(name) ?? [];
      categories.set(name, [...keys, post]);
    }
  }
  return feeCategories.filter((category) => categories.has(category))
    .map((category) => ({ category, fee, posts: categories.get(category)! }));
}
