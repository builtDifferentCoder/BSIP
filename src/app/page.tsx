import Link from 'next/link';
import { buttonClass, Card } from '@/components/ui';
import { site } from '@/config/site';

export default function Home() {
  return (
    <Card>
      <h2>Screening Test {site.recruitmentYear}</h2>
      <p>{site.postTypes} post types across {site.seats} seats</p>
      <p className="hint">Closing date: {site.closingDateLabel}</p>
      <p className="hint">Advertised age range: {site.ageRangeLabel}</p>
      <p className="hint">Screening test fee: {site.feeLabel} per post</p>
      {site.applicationsOpen && <Link href="/apply" className={buttonClass()}>Start application</Link>}
      <Link href="/signup" className={buttonClass()}>Create account</Link>
      <Link href="/login" className={buttonClass()}>Log in</Link>
    </Card>
  );
}
