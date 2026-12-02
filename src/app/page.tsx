import Link from 'next/link';
import { buttonClass } from '@/components/ui/button';
import { Money, Panel } from '@/components/ui/presentation';
import { site } from '@/config/site';

export default function Home() {
  return (
    <div className="form-column content-stack">
      <h1>{site.organisationShort} Screening Test {site.recruitmentYear}</h1>
      <Panel>
        <dl className="facts">
          <div><dt>Vacancies</dt><dd>{site.postTypes} post types across {site.seats} seats</dd></div>
          <div><dt>Closing date</dt><dd>{site.closingDateLabel}</dd></div>
          <div><dt>Advertised age range</dt><dd>{site.ageRangeLabel}</dd></div>
          <div><dt>Screening test fee</dt><dd><Money amount={site.feePerPost} /> per post</dd></div>
          <div><dt>Helpline</dt><dd><a className="mono" href={`tel:${site.contactPhone}`}>{site.contactPhone}</a></dd></div>
          <div><dt>Website</dt><dd><a href={site.contactWebsite}>{new URL(site.contactWebsite).hostname}</a></dd></div>
        </dl>
      </Panel>
      <div className="actions">
        <Link href="/signup" className={buttonClass('primary')}>Create account</Link>
        <Link href="/login" className={buttonClass('secondary')}>Log in</Link>
      </div>
    </div>
  );
}
