import type { ApplicationUI } from '@/app/apply/application-form';
import { totalExperience, yearsFromRange } from '../../logic/experience';
import { AcademicTable, AddRow, PostInput, setPostField, usePostRows } from './fields';

export function Experience({ app, recruitmentYear }: { app: ApplicationUI; recruitmentYear: number }) {
  const rows = usePostRows(app, 'experience', 3);
  const jobs = app.values.experience;

  function updateYears(index: number) {
    const row = app.form.getValues(`experience.${index}`);
    const years = yearsFromRange(row?.from, row?.to);
    if (years !== undefined) setPostField(app, `experience.${index}.years`, years);
  }

  return <div>
    <h3>Experience — one row for each job</h3>
    <p className="hint">Add a row for every place you have worked. Years are counted from From / To, or type the years directly. Tap &quot;Add another row&quot; if you have more jobs.</p>
    <div style={{ overflowX: 'auto' }}>
      <AcademicTable headers={['Organisation / Institution', 'Designation / Post', 'From', 'To', 'Years']}>
        {rows.rows.map((key, index) => {
          const first = index === 0;
          const prefix = `experience.${index}` as const;
          const year = { type: 'number', min: 1980, max: recruitmentYear, afterChange: () => updateYears(index) };
          return <tr className="exp-row" key={key}>
            <td><PostInput app={app} path={`${prefix}.organisation`} label="Organisation / Institution" className="eorg" placeholder={first ? 'e.g. District Office' : undefined} bare /></td>
            <td><PostInput app={app} path={`${prefix}.designation`} label="Designation / Post" className="edesig" placeholder={first ? 'e.g. Clerk' : undefined} bare /></td>
            <td><PostInput app={app} path={`${prefix}.from`} label="From" className="efrom" placeholder={first ? '2021' : undefined} {...year} bare /></td>
            <td><PostInput app={app} path={`${prefix}.to`} label="To" className="eto" placeholder={first ? '2024' : undefined} {...year} bare /></td>
            <td><PostInput app={app} path={`${prefix}.years`} label="Years" type="number" min={0} step={0.5} className="eyrs" placeholder={first ? '3' : undefined} bare /></td>
          </tr>;
        })}
      </AcademicTable>
    </div>
    <AddRow add={rows.add} disabled={rows.disabled}>+ Add another experience row</AddRow>
    <p className="muted" style={{ marginTop: 6 }} aria-live="polite">Total experience: {totalExperience(jobs?.map(({ years }) => ({ years })))} years</p>
  </div>;
}
