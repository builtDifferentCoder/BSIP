import { Check } from 'lucide-react';

export type RailStep = {
  label: string;
  href: string;
  status: 'complete' | 'current' | 'available' | 'locked';
};

export function StepRail({ steps }: { steps: readonly RailStep[] }) {
  const index = steps.findIndex((step) => step.status === 'current');
  const current = steps[index];

  return (
    <>
      {current && <div className="mobile-steps" role="status">
        <p>Step {index + 1} of {steps.length} · {current.label}</p>
        <progress aria-label="Application progress" value={index + 1} max={steps.length} />
      </div>}
      <nav className="step-rail" aria-label="Application steps">
        <ol>
          {steps.map((step, stepIndex) => {
            const content = <>
              <span className="step-rail-number" aria-hidden="true">
                {step.status === 'complete' ? <Check size={16} strokeWidth={1.75} /> : stepIndex + 1}
              </span>
              <span>{step.label}{step.status === 'complete' && <span className="sr-only"> (completed)</span>}</span>
            </>;
            return (
              <li key={step.href} className={`step-rail--${step.status}`}>
                {step.status === 'locked' ? <span className="step-rail-item" aria-disabled="true">{content}</span>
                  : step.status === 'current' ? <span className="step-rail-item" aria-current="step">{content}</span>
                    : <a className="step-rail-item" href={step.href}>{content}</a>}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}

export function StepHeader({ number, title, level = 1 }: { number: number; title: string; level?: 1 | 2 }) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <Heading className="step-header">
      <span className="step-header-number"><span className="sr-only">Step </span>{number}</span>
      {title}
    </Heading>
  );
}
