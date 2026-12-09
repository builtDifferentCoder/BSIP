import { existsSync } from 'node:fs';
import { join } from 'node:path';
import Image from 'next/image';
import Link from 'next/link';
import { buttonClass } from '@/components/ui';
import { site } from '@/config/site';
import { isDevelopment } from '@/lib/env';

const organisation = `${site.organisation} (${site.organisationShort})`;
const phoneLink = 'tel:' + site.queriesPhone.replace(/[^\d+]/g, '');

if (isDevelopment() && !existsSync(join(process.cwd(), 'public', site.userGuidePath))) {
  console.warn('The homepage user guide PDF is missing from the public directory.');
}

export default function Home() {
  return <div className="landing">
    <header className="landing-brand">
      <Image {...site.logos.basip} alt={site.logos.basip.alt} sizes="(max-width: 640px) 66px, 108px" priority />
      <div>
        <h1>{site.agencyName}</h1>
        <p className="landing-organisation">{organisation}</p>
        <p>Career Opportunities — Non-Gazetted Posts</p>
      </div>
      <Image {...site.logos.agency} alt={site.logos.agency.alt} sizes="(max-width: 640px) 66px, 108px" priority />
    </header>
    <h2 className="landing-title">{organisation} — Career Opportunities</h2>
    <table className="landing-actions" aria-label="Application information">
      <tbody>
        <tr>
          <td colSpan={2} className="landing-disclaimer">
            <p>Submit your application form online. Only online filled application forms will be entertained. Handwritten forms will not be entertained.</p>
            <p><span aria-hidden="true">☎ </span>Helpline: <a href={phoneLink}>{site.queriesPhone}</a></p>
          </td>
        </tr>
        <tr>
          <th scope="row">Advertisement :</th>
          <td>
            <div className="landing-advertisement-actions">
              <a href={site.advertisementPath} target="_blank" rel="noopener noreferrer" className={buttonClass()} aria-label="View advertisement (opens in a new tab)">View</a>
              <a href={site.advertisementPath} download="BASIP-Advertisement.jpeg" className={buttonClass('gold')} aria-label="Download advertisement image">Download</a>
            </div>
          </td>
        </tr>
        <tr>
          <th scope="row">User Guide :</th>
          <td><a href={site.userGuidePath} download className={buttonClass('gold')} aria-label="Download user guide PDF">Download</a></td>
        </tr>
        <tr>
          <th scope="row">For Online Application Form :</th>
          <td><Link href="/login" className={buttonClass()} aria-label="Click here for the online application form">Click Here</Link></td>
        </tr>
        <tr>
          <th scope="row">Last Date for Application Submission :</th>
          <td><strong className="landing-deadline">{site.closingDateLabel}</strong></td>
        </tr>
      </tbody>
    </table>
    <div className="landing-notes">
      <p><span className="req" aria-hidden="true">*</span> {site.mandatoryFields}</p>
      <p>{site.ageRelaxation}</p>
    </div>
  </div>;
}
