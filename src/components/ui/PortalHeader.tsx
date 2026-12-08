'use client';

import Image from 'next/image';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { site } from '@/config/site';

const logoClass = 'h-[40px] w-full object-contain min-[640px]:h-[64px]';
const logoSizes = '(min-width: 640px) 96px, 60px';

export function PortalHeader({ session, children }: { session?: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/') return null;
  return <header>
    <div className="header-strip">
      {session && <div className="header-session">{session}</div>}
      <div className="agency-line">
        <Image {...site.logos.agency} alt={site.logos.agency.alt} className="agency-logo" sizes="(min-width: 640px) 48px, 36px" priority />
        <span className="gold">{site.agencyName.toUpperCase()}</span>
      </div>
    </div>
    <div className="mx-auto grid max-w-[896px] grid-cols-[60px_minmax(0,1fr)_60px] items-center gap-[8px] pt-[4px] min-[640px]:grid-cols-[96px_minmax(0,1fr)_96px]">
      <Image {...site.logos.basip} alt={site.logos.basip.alt} className={logoClass} sizes={logoSizes} />
      <div className="[overflow-wrap:anywhere]">{children}</div>
      <Image {...site.logos.pakistan} alt={site.logos.pakistan.alt} className={logoClass} sizes={logoSizes} />
    </div>
  </header>;
}
