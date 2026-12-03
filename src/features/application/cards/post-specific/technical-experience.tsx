import { FileField, Required } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { totalTechnicalExperience } from '../../logic/experience';
import { AcademicTable, AddRow, PostInput, PostSelect, usePostRows } from './fields';

const sectors = ['Civil', 'Military'];

function Organisation({ app, index }: { app: ApplicationUI; index: number }) {
  const prefix = `techExperience.orgs.${index}` as const;
  const name = 'Organisation 0' + (index + 1);
  const aircraft = usePostRows(app, `${prefix}.aircraft`, 4);
  return <div className="orgblock">
    <h4>{name}</h4>
    <PostInput app={app} path={`${prefix}.name`} label="Name of organisation" placeholder="e.g. PIA Engineering" className="org-name" />
    <div className="row2">
      <PostSelect app={app} path={`${prefix}.sector`} label="Sector" choices={sectors} className="org-sector" />
      <div><label aria-hidden="true">&nbsp;</label><span className="muted">Experience certificate on letterhead, signed by Head of HR, is compulsory for each organisation you list.</span></div>
    </div>
    <AcademicTable className="org-table" headers={['Aircraft / Helicopter Type', 'Years', 'Months']}>
      {aircraft.rows.map((key, index) => {
        const row = `${prefix}.aircraft.${index}` as const;
        return <tr key={key}>
          <td><PostInput app={app} path={`${row}.type`} label="Aircraft / Helicopter Type" className="org-type"
            placeholder={'Type ' + (index + 1) + ' (Aircraft / Helicopter)'} bare /></td>
          <td><PostInput app={app} path={`${row}.years`} label="Years" className="org-yrs" type="number" min={0} step={0.5} bare /></td>
          <td><PostInput app={app} path={`${row}.months`} label="Months" className="org-mths" type="number" min={0} max={11} bare /></td>
        </tr>;
      })}
    </AcademicTable>
    <AddRow add={aircraft.add} disabled={aircraft.disabled}>+ Add another aircraft / helicopter row</AddRow>
    <FileField app={app} path={`${prefix}.certificate`} label={'Experience certificate — ' + name}
      required={!!app.values.techExperience?.orgs?.[index]?.name?.trim()} showRequiredMark={false} className="org-cert" />
  </div>;
}

export function TechnicalExperience({ app }: { app: ApplicationUI }) {
  return <div>
    <h3>Technical Experience — Aviation Maintenance / Engineering Field <Required /></h3>
    <p className="hint">Up to 4 organisations. For each organisation, list the aircraft / helicopter types you worked on, with years and months. Experience certificate on the organisation&apos;s letterhead, signed by the Head of HR, is compulsory.</p>
    {[0, 1, 2, 3].map((index) => <Organisation app={app} index={index} key={index} />)}
    <p className="muted" style={{ marginTop: 6 }} aria-live="polite">Total technical experience: {totalTechnicalExperience(app.values.techExperience?.orgs)} years</p>
  </div>;
}

export function AtcExperience({ app }: { app: ApplicationUI }) {
  const atc = app.values.atc;
  return <div>
    <h3>Air Traffic Controller Assistant Experience</h3>
    <p className="hint">Only if it applies to you.</p>
    <div className="row2">
      <PostSelect app={app} path="atc.sector" label="Sector" choices={sectors} />
      <PostInput app={app} path="atc.institute" label="Training institute" />
    </div>
    <div className="row2">
      <PostInput app={app} path="atc.years" label="Years" type="number" min={0} step={0.5} />
      <PostInput app={app} path="atc.months" label="Months" type="number" min={0} max={11} />
    </div>
    <FileField app={app} path="atc.certificate" label="ATC qualification certificate"
      required={!!(atc?.sector || atc?.institute?.trim())} showRequiredMark={false} />
  </div>;
}
