import { ApplicationCard } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import type { ApplicationConfig } from '../../config';
import { visibleBlocks } from '../../logic/derive';
import { AcademicQualifications } from './academics';
import { Driving } from './driving';
import { Experience } from './experience';
import { AdditionalInvestigations, InvestigationCourses, InvestigationExperience } from './investigations';
import { Office } from './office';
import { AtcExperience, TechnicalExperience } from './technical-experience';
import { TechnicalQualification } from './technical-qualification';

export function PostSpecificCard({ app, config }: { app: ApplicationUI; config: ApplicationConfig }) {
  const visible = visibleBlocks(app.values.posts ?? []);
  return <ApplicationCard step={3} title="Post-Specific Requirements" id="post-specific" tabIndex={-1}>
    <p className="hint">These questions change with the posts you ticked in Step 2. If you ticked posts from different groups, the questions for all of them appear below. The eligibility check uses these answers together with your age.</p>
    <AcademicQualifications app={app} />
    {visible.technical && <>
      <TechnicalQualification app={app} today={config.today} />
      <TechnicalExperience app={app} />
      <AtcExperience app={app} />
      <InvestigationExperience app={app} />
      <InvestigationCourses app={app} />
      <AdditionalInvestigations app={app} />
    </>}
    {visible.office && <Office app={app} />}
    {visible.driver && <Driving app={app} />}
    {visible.experience && <Experience app={app} recruitmentYear={config.recruitmentYear} />}
  </ApplicationCard>;
}
