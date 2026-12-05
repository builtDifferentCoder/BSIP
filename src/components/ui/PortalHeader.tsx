import Image from 'next/image';
import type { ReactNode } from 'react';
import { site } from '@/config/site';

export function PortalHeader({ session, children }: { session?: ReactNode; children: ReactNode }) {
  return <header>
    <div className="header-strip">
      {session && <div className="header-session">{session}</div>}
      <div className="gold">{site.agencyName.toUpperCase()}</div>
    </div>
    <div className="mx-auto grid max-w-4xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 pt-1">
      <Image {...site.logos.basip} alt={site.logos.basip.alt} className="h-10 w-15 object-contain sm:h-16 sm:w-24" />
      <div>{children}</div>
      <Image {...site.logos.pakistan} alt={site.logos.pakistan.alt} className="h-10 w-15 object-contain sm:h-16 sm:w-24" />
    </div>
  </header>;
}
