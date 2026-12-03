import { FieldMessage, FileField, useField } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { courses } from '../../data/courses';
import { investigationExperience, investigations } from '../../data/investigations';
import { AcademicTable, AddRow, CheckInput, PostInput, PostSelect, setPostField, usePostRows } from './fields';

export function InvestigationExperience({ app }: { app: ApplicationUI }) {
  return <div>
    <h3>Aircraft Accident Investigation Experience</h3>
    {investigationExperience.map((name, index) => {
      const prefix = `investigationExperience.${index}` as const;
      const nameRow = () => setPostField(app, `${prefix}.name`, name);
      return <div className="orgblock" key={name}>
        <h4>{name}</h4>
        <div className="row2">
          <PostInput app={app} path={`${prefix}.years`} label="No. of years" className="inv-yrs" type="number" min={0} step={0.5} beforeChange={nameRow} />
          <PostInput app={app} path={`${prefix}.institute`} label="Institute" className="inv-inst" beforeChange={nameRow} />
        </div>
        <FileField app={app} path={`${prefix}.certificate`} label="Experience certificate" className="inv-cert"
          required={(app.values.investigationExperience?.[index]?.years ?? 0) > 0} showRequiredMark={false} onPick={nameRow} />
      </div>;
    })}
  </div>;
}

const inlineText = { width: 220, display: 'inline-block' };
const inlineFile = { width: 'auto', display: 'inline-block' };

function Course({ app, index, name }: { app: ApplicationUI; index: number; name: typeof courses[number] }) {
  const prefix = `courses.${index}` as const;
  const path = `${prefix}.ticked` as const;
  const { message } = useField({ app, path });
  const nameRow = () => setPostField(app, `${prefix}.name`, name);
  const checked = app.values.courses?.[index]?.ticked;
  return <div className="checkline course-item">
    <CheckInput app={app} path={path} label={name} className="course-chk" beforeChange={nameRow} />
    <div>
      <label htmlFor={path} style={{ display: 'inline', margin: 0, font: 'inherit' }}><b>{name}</b></label>
      {name.startsWith('Other') && <> — <PostInput app={app} path={`${prefix}.other`} label="Specify the course"
        placeholder="Specify the course" className="course-other" style={inlineText} beforeChange={nameRow} required={checked} bare /></>}
      <br /><span className="muted">Training institute:</span>{' '}
      <PostInput app={app} path={`${prefix}.institute`} label={'Training institute — ' + name}
        placeholder="Training institute" className="course-inst" style={inlineText} beforeChange={nameRow} bare />
      {' '}<span className="muted">Certificate:</span>{' '}
      <FileField app={app} path={`${prefix}.certificate`} label={'Certificate — ' + name} className="course-cert"
        style={inlineFile} required={checked} onPick={nameRow} bare />
      <FieldMessage path={path} message={message} />
    </div>
  </div>;
}

export function InvestigationCourses({ app }: { app: ApplicationUI }) {
  return <div>
    <h3>Investigation Courses (if any)</h3>
    <p className="hint">Tick the courses you have done. The qualification certificate from the training institute is compulsory for each ticked course.</p>
    {courses.map((name, index) => <Course key={name} app={app} index={index} name={name} />)}
  </div>;
}

const counts = [
  { value: 0, label: '0 — none' },
  ...Array.from({ length: 10 }, (_, index) => ({ value: index + 1, label: String(index + 1) })),
  { value: 11, label: 'More than 10' },
];

function InvestigationDetails({ app, index, name }: {
  app: ApplicationUI; index: number; name: typeof investigations[number];
}) {
  const prefix = `additionalInformation.${index}` as const;
  const nameRow = () => setPostField(app, `${prefix}.name`, name);
  const saved = app.values.additionalInformation?.[index];
  const count = Math.min(saved?.count ?? 0, 10);
  const rows = usePostRows(app, `${prefix}.rows`, 10);
  return <div className="orgblock ai-block">
    <h4>{name}</h4>
    <PostSelect app={app} path={`${prefix}.count`} label="Number of investigations" className="ai-count"
      choices={counts} blank={false} beforeChange={nameRow} />
    <AcademicTable className="ai-table" headers={['Aircraft / Helicopter Type', 'Registration No.']}>
      {rows.rows.map((key, index) => {
        const row = saved?.rows?.[index];
        const active = index < count || index >= 10 || Boolean(row?.type?.trim() || row?.registrationNo?.trim());
        if (!active) return null;
        return <tr key={key}>
          <td><PostInput app={app} path={`${prefix}.rows.${index}.type`} label="Aircraft / Helicopter Type" className="ai-type"
            placeholder={'Type ' + (index + 1) + ' (Aircraft / Helicopter)'} beforeChange={nameRow} bare /></td>
          <td><PostInput app={app} path={`${prefix}.rows.${index}.registrationNo`} label="Registration No." className="ai-reg"
            placeholder="Registration No." beforeChange={nameRow} bare /></td>
        </tr>;
      })}
    </AcademicTable>
    <AddRow disabled={rows.disabled} add={() => { nameRow(); rows.add(); }}>+ Add another investigation row</AddRow>
  </div>;
}

export function AdditionalInvestigations({ app }: { app: ApplicationUI }) {
  return <div>
    <h3>Additional Information — Investigations (if any)</h3>
    <p className="hint">Choose the number of investigations (1 to 10, or more than 10), then give the aircraft / helicopter type and registration number for each. Rows appear for the number you choose — tap &quot;+ Add another investigation row&quot; for more.</p>
    {investigations.map((name, index) => <InvestigationDetails key={name} app={app} index={index} name={name} />)}
  </div>;
}
