import type { Metadata } from 'next';
import Link from 'next/link';
import { IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from 'next/font/google';
import { site } from '@/config/site';
import '@/lib/env.server';
import './globals.css';

const serif = Source_Serif_4({ subsets: ['latin'], weight: '600', variable: '--face-heading', display: 'swap' });
const sans = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--face-body', display: 'swap' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: '400', variable: '--face-mono', display: 'swap' });

export const metadata: Metadata = {
  title: { default: site.name, template: `%s | ${site.organisationShort}` },
  description: `Screening test applications for ${site.organisation}.`,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-PK" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <header className="site-header">
          <div className="site-inner">
            <p className="agency-name">{site.agencyName}</p>
            <Link className="site-name" href="/">{site.name}</Link>
            <p className="site-organisation">{site.organisation}</p>
          </div>
        </header>
        <main id="main-content" className="site-main" tabIndex={-1}>{children}</main>
        <footer className="site-footer">
          <div className="site-inner">
            <p>{site.agencyName}</p>
            <p>{site.agencyAddress}</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
