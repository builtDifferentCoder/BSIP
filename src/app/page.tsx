import Link from 'next/link';
import { buttonClass, Card } from '@/components/ui';
import { site } from '@/config/site';

const noticeClass = 'muted m-[0px]! rounded-[4px] border border-solid border-current text-[color:inherit]! px-[8px] py-[6px]';

export default function Home() {
  return (
    <Card>
      <h2>Screening Test {site.recruitmentYear}</h2>
      <div className="row2 min-[521px]:grid-cols-[minmax(0,1fr)_42%]!">
        <div>
          <p>{site.postTypes} posts across {site.seats} seats</p>
          <p className="hint">Closing date: {site.closingDateLabel}</p>
          <p className="hint">Advertised age range: {site.ageRangeLabel}</p>
          <p className="hint mb-[0px]!">Screening test fee: {site.feeLabel} per category</p>
        </div>
        <div className="grid content-start gap-[12px] pt-[7px]">
          <p className={noticeClass}><span className="req" aria-hidden="true">*</span> {site.mandatoryFields}</p>
          <p className={noticeClass + ' text-justify'}>{site.ageRelaxation}</p>
        </div>
      </div>
      {site.applicationsOpen && <Link href="/apply" className={buttonClass()}>Start application</Link>}
      <Link href="/signup" className={buttonClass()}>Create account</Link>
      <Link href="/login" className={buttonClass()}>Log in</Link>
    </Card>
  );
}
