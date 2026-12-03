import { FieldMessage, FileField, useField } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { officeRowsFor } from '../../logic/derive';
import { AcademicTable, PostInput, PostRadio, setPostField } from './fields';

type Software = ReturnType<typeof officeRowsFor>[number];

function SoftwareRow({ app, index, name }: { app: ApplicationUI; index: number; name: Software }) {
  const prefix = `office.${index}` as const;
  const nameRow = () => setPostField(app, `${prefix}.name`, name);
  const { message } = useField({ app, path: `${prefix}.level` });
  return <tr className="off-row">
    <td>{name}
      {name.startsWith('Other Software') && <> <PostInput app={app} path={`${prefix}.other`} label={'Specify software — ' + name}
        placeholder="Specify software" style={{ width: 150, display: 'inline-block' }} className="off-spec" beforeChange={nameRow} bare /></>}
    </td>
    {['Self', 'Trained'].map((choice, radioIndex) => <td key={choice} style={{ textAlign: 'center' }}>
      <PostRadio app={app} path={`${prefix}.level`} choice={choice} label={name + ' — ' + choice}
        first={radioIndex === 0} beforeChange={nameRow} />
      {radioIndex === 0 && <FieldMessage path={`${prefix}.level`} message={message} />}
    </td>)}
    <td><FileField app={app} path={`${prefix}.certificate`} label={'Qualification certificate — ' + name}
      className="off-cert" required={app.values.office?.[index]?.level === 'Trained'} onPick={nameRow} bare /></td>
  </tr>;
}

export function Office({ app }: { app: ApplicationUI }) {
  const options = officeRowsFor(app.values.posts ?? []);
  const byName = new Map<Software, number>();
  const used = new Set<number>();
  app.values.office?.forEach((row, index) => {
    if (row.name) { byName.set(row.name, index); used.add(index); }
  });
  const rows = options.map((name) => {
    let index = byName.get(name);
    if (index === undefined) {
      index = 0;
      while (used.has(index)) index++;
      used.add(index);
    }
    return { name, index };
  });
  return <div>
    <h3>Command on MS Office</h3>
    <p className="hint">For each software, choose Self or Trained. If Trained, the qualification certificate is compulsory.</p>
    <AcademicTable headers={['Software', 'Self', 'Trained', 'Qualification Certificate (if trained)']}>
      {rows.map(({ name, index }) => <SoftwareRow app={app} key={name} name={name} index={index} />)}
    </AcademicTable>
  </div>;
}
