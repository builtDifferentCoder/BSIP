import { headers } from 'next/headers';
import type { Metadata } from 'next';
import { LogoutLink } from '@/components/auth/logout-link';
import { site } from '@/config/site';
import { getSession } from '@/server/auth/session';
import '@/lib/env.server';
import './globals.css';

export const metadata: Metadata = {
  title: { default: site.name, template: `%s | ${site.organisationShort}` },
  description: `Screening test applications for ${site.organisation}.`,
};

const separator = ' \u00a0|\u00a0 ';

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if ((await headers()).has('x-basip-admin-page')) {
    return <html lang="en-PK"><body>{children}</body></html>;
  }
  const user = await getSession();
  return (
    <html lang="en-PK">
      <body>
        <header>
          <div className="header-strip">
            {user && <div className="header-session">{user.fullName} <LogoutLink className="header-logout" /></div>}
            <div className="gold">{site.agencyName.toUpperCase()}</div>
          </div>
          <h1>{site.name}</h1>
          <p>{`${site.organisation} (${site.organisationShort}) — ${site.seats} Posts (${site.postRange})`}</p>
          <p>{`Screening Test ${site.recruitmentYear}${separator}${site.websiteLabel}${separator}${site.contactPhone}`}</p>
        </header>
        {site.noticeText && (
          <div className="samplebar">
            {site.noticeTitle ? <><b>{site.noticeTitle}</b>{` ${site.noticeText}`}</> : site.noticeText}
          </div>
        )}
        <div className="wrap">
          <main>{children}</main>
          <footer>{`${site.footerCredit}${separator}${site.agencyAddress}`}</footer>
        </div>
      </body>
    </html>
  );
}
