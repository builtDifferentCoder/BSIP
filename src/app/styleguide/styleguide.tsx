'use client';

import { useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import {
  Button, Checkbox, CheckboxGroup, DateField, ErrorSummary, FileField, Money,
  Mono, Notice, Panel, RadioGroup, RowCards, Select, StepHeader, StepRail, TextField,
  type RailStep,
} from '@/components/ui';
import { site } from '@/config/site';

const stepNames = [
  'Personal information', 'Posts applied for', 'Post-specific requirements',
  'Supporting documents', 'Check eligibility', 'Payment', 'Declaration and submit',
];

const steps: RailStep[] = stepNames.map((label, index) => ({
  label, href: `#step-example-${index + 1}`, status: index < 2 ? 'complete' : index === 2 ? 'current' : 'locked',
}));

const radioOptions = [
  { value: 'ltv', label: 'LTV — Valid' },
  { value: 'htv', label: 'HTV — Valid' },
  { value: 'both', label: 'LTV & HTV — Both Valid' },
];

const checkboxOptions = [
  { value: 'udc', label: 'UDC (BPS-13)' },
  { value: 'assistant', label: 'Assistant (BPS-15)' },
];

const states = ['Default', 'Focus', 'Error', 'Disabled', 'Filled'] as const;
type State = typeof states[number];

function Sample({ title, children }: { title: string; children: ReactNode }) {
  return <Panel className="control-stack"><h2>{title}</h2>{children}</Panel>;
}

function previewFile() {
  const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jA1sAAAAASUVORK5CYII='), (char) => char.charCodeAt(0));
  return new File([bytes], 'example-scan.png', { type: 'image/png', lastModified: 0 });
}

function FieldExamples({ state }: { state: State }) {
  const key = state.toLowerCase();
  const filled = state === 'Filled';
  const disabled = state === 'Disabled';
  const error = state === 'Error';
  const focus = state === 'Focus';
  const [licence, setLicence] = useState(filled ? 'ltv' : '');
  const [posts, setPosts] = useState<string[]>(filled ? ['udc'] : []);
  const [files, setFiles] = useState<File[]>(() => filled ? [previewFile()] : []);

  const preview = focus ? { 'data-preview-focus': '' } : {};
  return (
    <section className="control-stack" aria-labelledby={`example-${key}`}>
      <h3 id={`example-${key}`} className="preview-state">{state}</h3>
      <TextField
        {...preview}
        id={`cnic-${key}`}
        name={`cnic-${key}`}
        label="CNIC number"
        hint="Enter 13 digits without dashes."
        inputMode="numeric"
        maxLength={13}
        className="mono"
        defaultValue={filled ? '3520212345678' : ''}
        error={error ? 'Enter your CNIC as 13 digits without dashes.' : undefined}
        disabled={disabled}
        required
      />
      <DateField
        {...preview}
        id={`date-${key}`}
        label="Date of birth"
        defaultValue={filled ? '2000-06-15' : ''}
        error={error ? 'Enter your date of birth.' : undefined}
        disabled={disabled}
        required
      />
      <Select
        {...preview}
        id={`province-${key}`}
        label="Province"
        defaultValue={filled ? 'Punjab' : ''}
        error={error ? 'Select your province.' : undefined}
        disabled={disabled}
        required
      >
        <option value="">Select a province</option>
        <option>Punjab</option>
        <option>Sindh</option>
      </Select>
      <RadioGroup
        {...preview}
        id={`licence-${key}`}
        name={`licence-${key}`}
        label="Driving licence"
        options={radioOptions}
        value={licence}
        onChange={setLicence}
        error={error ? 'Select your driving licence type.' : undefined}
        disabled={disabled}
        required
      />
      <CheckboxGroup
        {...preview}
        id={`posts-${key}`}
        name={`posts-${key}`}
        label="Posts applied for"
        hint="Select one or more posts."
        options={checkboxOptions}
        value={posts}
        onChange={setPosts}
        error={error ? 'Select at least one post.' : undefined}
        disabled={disabled}
        required
      />
      <Checkbox
        {...preview}
        id={`declaration-${key}`}
        label="I agree to the declaration"
        defaultChecked={filled}
        error={error ? 'Confirm you agree to the declaration.' : undefined}
        disabled={disabled}
        required
      />
      <FileField
        {...preview}
        id={`document-${key}`}
        label="Academic degree or result card"
        value={files}
        onChange={setFiles}
        error={error ? 'Attach your academic degree or result card.' : undefined}
        disabled={disabled}
        required
      />
    </section>
  );
}

export function Styleguide() {
  const [attempt, setAttempt] = useState(0);
  const [rows, setRows] = useState(1);

  return (
    <div className="preview-layout">
      <StepRail steps={steps} />
      <div className="form-column content-stack">
        <h1>Style guide</h1>
        <div id="step-example-3"><StepHeader number={3} title={stepNames[2]} level={2} /></div>
        <Sample title="Buttons">
          <div className="actions">
            <Button>Continue</Button>
            <Button variant="secondary">Back</Button>
            <Button variant="quiet">Save draft</Button>
            <Button variant="danger">Discard draft</Button>
            <Button data-preview-focus>Focus example</Button>
            <Button disabled>Unavailable</Button>
          </div>
        </Sample>
        <Sample title="Notices">
          <div id="step-example-1"><Notice heading="Supporting documents">Attach clear scans of your documents.</Notice></div>
          <div id="step-example-2"><Notice tone="success" heading="Draft saved">You can return to your draft later.</Notice></div>
          <Notice tone="warning" heading="Read before paying">Your age is outside the advertised range.</Notice>
          <Notice tone="danger" heading="You are not eligible for the selected posts">Review the posts you selected.</Notice>
        </Sample>
        <Sample title="Error summary">
          <ErrorSummary
            focus={attempt > 0}
            focusKey={attempt}
            issues={[
              { fieldId: 'cnic-error', message: 'Enter your CNIC as 13 digits without dashes.' },
              { fieldId: 'posts-error', message: 'Select at least one post.' },
            ]}
          />
          <div><Button onClick={() => setAttempt((count) => count + 1)}>Show error summary focus</Button></div>
        </Sample>
        <Sample title="Form controls">
          {states.map((state) => <FieldExamples key={state} state={state} />)}
        </Sample>
        <Sample title="Table and row cards">
          <RowCards
            caption="Academic qualifications"
            columns={[{ key: 'level', label: 'Qualification' }, { key: 'institute', label: 'Institute / Board' }, { key: 'score', label: 'Marks obtained' }]}
            rows={Array.from({ length: rows }, (_, index) => ({
              key: String(index),
              cells: index === 0
                ? { level: 'Intermediate', institute: 'BISE Peshawar', score: <Mono>845</Mono> }
                : { level: <TextField label={`Qualification ${index + 1}`} />, institute: <TextField label={`Institute ${index + 1}`} />, score: <TextField label={`Marks ${index + 1}`} type="number" className="mono" /> },
            }))}
          />
          <div><Button variant="quiet" onClick={() => setRows((count) => count + 1)}>
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" /> Add another row
          </Button></div>
        </Sample>
        <Sample title="Money and reference numbers">
          <p>Screening test fee <Money amount={site.feePerPost} /></p>
          <p>Example CNIC <Mono>3520212345678</Mono></p>
        </Sample>
      </div>
    </div>
  );
}
