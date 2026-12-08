import { postKeys, technicalPost, type PostKey } from '@/features/application/data/posts';
import type { voucherStatuses } from './presentation';

export function resourceMaterialLinks(
  status: keyof typeof voucherStatuses,
  posts: readonly PostKey[],
  urls: { technical?: string; nontechnical?: string },
) {
  if (status !== 'verified') return [];
  const selected = postKeys.filter((post) => posts.includes(post));
  const technical = selected.some(technicalPost);
  const nontechnical = selected.some((post) => !technicalPost(post));
  const both = technical && nontechnical;
  return [
    ...(technical && urls.technical ? [{
      href: urls.technical, label: both ? 'Resource material — Technical posts' : 'Download resource material',
    }] : []),
    ...(nontechnical && urls.nontechnical ? [{
      href: urls.nontechnical, label: both ? 'Resource material — Non-technical posts' : 'Download resource material',
    }] : []),
  ];
}
