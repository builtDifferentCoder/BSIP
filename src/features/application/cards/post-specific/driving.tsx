import { FileField, Required } from '@/app/apply/application-fields';
import type { ApplicationUI } from '@/app/apply/application-form';
import { RadioLine } from './fields';

export function Driving({ app }: { app: ApplicationUI }) {
  return <div>
    <h3>Driving Licence <Required /></h3>
    <RadioLine app={app} path="driving.licenceType" label="Driving Licence" choices={[
      { value: 'LTV', label: 'LTV — Valid' },
      { value: 'HTV', label: 'HTV — Valid' },
      { value: 'LTV & HTV', label: 'LTV & HTV — Both Valid' },
    ]} />
    <FileField app={app} path="driving.front" label="Licence — front side" required />
    <FileField app={app} path="driving.back" label="Licence — back side" required />
  </div>;
}
