import 'server-only';
import { buttonClass } from '@/components/ui';
import { resourceMaterialLinks } from '@/features/voucher/resource-material';
import { loadResourceMaterialEnv } from '@/lib/env';

export function ResourceMaterial({ status, posts }: {
  status: Parameters<typeof resourceMaterialLinks>[0];
  posts: Parameters<typeof resourceMaterialLinks>[1];
}) {
  if (status !== 'verified') return null;
  const env = loadResourceMaterialEnv();
  const links = resourceMaterialLinks(status, posts, {
    technical: env.RESOURCE_MATERIAL_TECHNICAL_URL,
    nontechnical: env.RESOURCE_MATERIAL_NONTECHNICAL_URL,
  });
  if (!links.length) return null;
  return <section>
    <h3>Resource material</h3>
    {links.map(({ href, label }) => (
      <a key={label} href={href} target="_blank" rel="noopener noreferrer" className={buttonClass()}>{label}</a>
    ))}
  </section>;
}
