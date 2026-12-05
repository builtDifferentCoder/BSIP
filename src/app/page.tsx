import Link from 'next/link';
import { buttonClass, Card } from '@/components/ui';
import { site } from '@/config/site';

export default function Home() {
  return (
    <Card>
      <h2>Screening Test {site.recruitmentYear}</h2>
      <div className="row2">
        <div>
          <p>{site.postTypes} posts across {site.seats} seats</p>
          <p className="hint">Closing date: {site.closingDateLabel}</p>
          <p className="hint">Advertised age range: {site.ageRangeLabel}</p>
          <p className="hint">Screening test fee: {site.feeLabel} per post</p>
          {site.applicationsOpen && <Link href="/apply" className={buttonClass()}>Start application</Link>}
          <Link href="/signup" className={buttonClass()}>Create account</Link>
          <Link href="/login" className={buttonClass()}>Log in</Link>
        </div>
        <div className="self-center">
          <p className="muted rounded-sm border border-solid border-brand-green p-2"><span className="req" aria-hidden="true">*</span> {site.mandatoryFields}</p>
          <p className="muted rounded-sm border border-solid border-brand-green p-2 text-justify">{site.ageRelaxation}</p>
        </div>
      </div>
    </Card>
  );
}
