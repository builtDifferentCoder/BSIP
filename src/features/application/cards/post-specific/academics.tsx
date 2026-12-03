import { FileField, Required } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { qualificationLevels } from '../../data/qualification-levels';
import { otherQualificationValue, qualificationOptionsFor } from '../../logic/derive';
import { percentage } from '../../logic/experience';
import { AcademicTable, AddRow, PostInput, PostSelect, setPostField, usePostRows } from './fields';

export function AcademicQualifications({ app }: { app: ApplicationUI }) {
  const selected = app.values.posts ?? [];
  const options = qualificationOptionsFor(selected);
  const qualification = app.values.relevantQualification;
  const other = qualification === otherQualificationValue;
  const placeholder = selected.length ? '— Select your qualification —' : '— Select a post first —';
  const qualificationName = (other && app.values.relevantQualificationOther?.trim()) ||
    options.find((option) => option.value === qualification)?.label || placeholder;
  const rows = usePostRows(app, 'academics', 1);

  function add() {
    const index = rows.rows.length;
    rows.add();
    setPostField(app, `academics.${index}.level`, 'Matric');
  }

  return <div>
    <PostSelect app={app} path="relevantQualification" label="Qualification relevant to this post" blank={placeholder} choices={options} required />
    {other && <PostInput app={app} path="relevantQualificationOther" label="Please specify your qualification"
      placeholder="Write the exact name of your degree / certificate" required />}
    <h4 style={{ marginTop: 12 }}>Academic qualifications — Matric to PhD</h4>
    <p className="hint">Add every qualification you hold, from Matric to your highest degree. The first row is the qualification relevant to this post (chosen above) — its institute, grade, marks and certificate go here. Tap &quot;+ Add another qualification&quot; for each further degree. Certificate is compulsory for the first row only.</p>
    <AcademicTable headers={['Qualification', 'Institute / Board', 'Grade / GPA', 'Marks Obtained', 'Total Marks', '%', <>Certificate <Required /></>]}>
      {rows.rows.map((key, index) => {
        const row = app.values.academics?.[index];
        const amount = percentage(row?.obtained, row?.total);
        const prefix = `academics.${index}` as const;
        return <tr key={key}>
          <td>{index === 0 ? <span className="qual-level-label"><b>{qualificationName}</b></span> : <>
            <PostSelect app={app} path={`${prefix}.level`} label="Qualification" choices={qualificationLevels}
              className="qual-level" bare />
            {row?.level === 'Other' && <PostInput app={app} path={`${prefix}.levelOther`} label="Specify qualification"
              placeholder="Specify" className="qual-level-other" style={{ marginTop: 4 }} bare />}
          </>}</td>
          <td><PostInput app={app} path={`${prefix}.institute`} label="Institute / Board" placeholder="e.g. BISE Peshawar" className="qual-inst" bare /></td>
          <td><PostInput app={app} path={`${prefix}.grade`} label="Grade / GPA" placeholder="e.g. A / 3.5" className="qual-grade" bare /></td>
          <td><PostInput app={app} path={`${prefix}.obtained`} label="Marks Obtained" type="number" min={0} className="qual-obt" bare /></td>
          <td><PostInput app={app} path={`${prefix}.total`} label="Total Marks" type="number" min={0} className="qual-tot" bare /></td>
          <td><input className="qual-pct" readOnly aria-label="Percentage" value={amount === undefined ? '' : amount.toFixed(1) + '%'} /></td>
          <td><FileField app={app} path={`${prefix}.certificate`} label="Qualification certificate" required={index === 0} className="qual-cert" bare /></td>
        </tr>;
      })}
    </AcademicTable>
    <AddRow add={add} disabled={rows.disabled}>+ Add another qualification</AddRow>
  </div>;
}
