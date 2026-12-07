import { Required } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { totalTechnicalExperience } from '../../logic/experience';
import { AcademicTable, AddRow, PostInput, PostSelect, usePostRows } from './fields';

const sectors = ['Civil', 'Military'];

function Organisation({ app, index, remove }: { app: ApplicationUI; index: number; remove?: () => void }) {
  const prefix = `techExperience.orgs.${index}` as const;
  const name = 'Organisation ' + String(index + 1).padStart(2, '0');
  const aircraft = usePostRows(app, `${prefix}.aircraft`, 1);
  return <div className="orgblock">
    <h4>{name}</h4>
    {remove && <button type="button" className="req border-0 bg-transparent underline" disabled={app.busy || !app.ready} onClick={remove}>Remove</button>}
    <PostInput app={app} path={`${prefix}.name`} label="Name of organisation" placeholder="e.g. PIA Engineering" className="org-name" />
    <PostSelect app={app} path={`${prefix}.sector`} label="Sector" choices={sectors} className="org-sector" />
    <AcademicTable className="org-table" headers={['Aircraft / Helicopter Type', 'Years', 'Months', '']}>
      {aircraft.rows.map((key, index) => {
        const row = `${prefix}.aircraft.${index}` as const;
        return <tr key={key}>
          <td><PostInput app={app} path={`${row}.type`} label="Aircraft / Helicopter Type" className="org-type"
            placeholder={'Type ' + (index + 1) + ' (Aircraft / Helicopter)'} bare /></td>
          <td><PostInput app={app} path={`${row}.years`} label="Years" className="org-yrs" type="number" min={0} step={0.5} bare /></td>
          <td><PostInput app={app} path={`${row}.months`} label="Months" className="org-mths" type="number" min={0} max={11} bare /></td>
          <td>{index > 0 && <button type="button" className="req border-0 bg-transparent underline" disabled={app.busy || !app.ready} onClick={() => aircraft.remove(index)}>Remove</button>}</td>
        </tr>;
      })}
    </AcademicTable>
    <AddRow add={aircraft.add} disabled={aircraft.disabled}>+ Add another aircraft / helicopter row</AddRow>
  </div>;
}

export function TechnicalExperience({ app }: { app: ApplicationUI }) {
  const organisations = usePostRows(app, 'techExperience.orgs', 1, 10);
  return <div>
    <h3>Technical Experience — Aviation Maintenance / Engineering Field <Required /></h3>
    <p className="hint">Up to 10 organisations. For each organisation, list the aircraft / helicopter types you worked on, with years and months.</p>
    {organisations.rows.map((index) => <Organisation app={app} index={index} key={index}
      remove={index ? () => organisations.remove(index) : undefined} />)}
    <AddRow add={organisations.add} disabled={organisations.disabled}>+ Add another organisation</AddRow>
    <p className="muted" style={{ marginTop: 6 }} aria-live="polite">Total technical experience: {totalTechnicalExperience(app.values.techExperience?.orgs)} years</p>
  </div>;
}

export function AtcExperience({ app }: { app: ApplicationUI }) {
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
  </div>;
}
