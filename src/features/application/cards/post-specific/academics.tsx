import { Locked } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { qualificationLevels } from '../../data/qualification-levels';
import { otherQualificationValue, qualificationOptionsFor } from '../../logic/derive';
import { AcademicTable, AddRow, PostInput, PostSelect, setPostField, usePostRows } from './fields';

export function AcademicQualifications({ app }: { app: ApplicationUI }) {
  const selected = app.values.posts ?? [];
  const options = qualificationOptionsFor(selected);
  const qualification = app.values.relevantQualification;
  const other = qualification === otherQualificationValue;
  const placeholder = selected.length ? '— Select your qualification —' : '— Select a post first —';
  const qualificationName = (other && app.values.relevantQualificationOther?.trim()) ||
    options.find((option) => option.value === qualification)?.label || placeholder;
  const rows = usePostRows(app, 'academics', app.submitted ? 0 : 1);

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
    <p className="hint">Add every qualification you hold, from Matric to your highest degree. The first row is the qualification relevant to this post (chosen above). For CGPA, write e.g. 3.45 out of 4.00.</p>
    <AcademicTable headers={['Qualification', 'Institute / Board', 'Obtained Marks / CGPA', 'Total Marks / CGPA', <span className="sr-only" key="actions">Actions</span>]}>
      {rows.rows.map((key, index) => {
        const row = app.values.academics?.[index];
        const locked = app.submitted && index < app.savedAcademicCount;
        const relevantRow = index === 0 && (!app.submitted || (locked && !row?.level));
        const required = index === 0 || !!row?.level;
        const prefix = `academics.${index}` as const;
        return <tr key={key}>
          <td>{relevantRow ? <span className="qual-level-label"><b>{qualificationName}</b></span> : <>
            <PostSelect app={app} path={`${prefix}.level`} label="Qualification" choices={qualificationLevels}
              className="qual-level" disabled={locked} bare />
            {row?.level === 'Other' && <PostInput app={app} path={`${prefix}.levelOther`} label="Specify qualification"
              placeholder="Specify" className="qual-level-other" style={{ marginTop: 4 }} disabled={locked} bare />}
          </>}</td>
          <td><PostInput app={app} path={`${prefix}.institute`} label="Institute / Board" placeholder="e.g. BISE Peshawar" className="qual-inst" disabled={locked} bare /></td>
          <td><PostInput app={app} path={`${prefix}.obtained`} label="Obtained Marks / CGPA" type="number" min={0} step={0.01}
            inputMode="decimal" placeholder="e.g. 850 or 3.45" required={required} disabled={locked} bare /></td>
          <td><PostInput app={app} path={`${prefix}.total`} label="Total Marks / CGPA" type="number" min={0} step={0.01}
            inputMode="decimal" placeholder="e.g. 1100 or 4.00" required={required} disabled={locked} bare /></td>
          <td>{row && !locked && <button type="button" className="req border-0 bg-transparent underline"
            disabled={app.busy || !app.ready} aria-label={`Remove qualification ${index + 1}`}
            onClick={() => rows.remove(index, 0)}>Remove</button>}</td>
        </tr>;
      })}
    </AcademicTable>
    {app.submitted && <Locked />}
    <AddRow add={add} disabled={rows.disabled}>+ Add another qualification</AddRow>
  </div>;
}
