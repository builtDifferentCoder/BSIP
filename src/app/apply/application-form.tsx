'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { formatMoney, site } from '@/config/site';
import { PostSpecificCard } from '@/features/application/cards/post-specific/post-specific-card';
import type { ApplicationConfig } from '@/features/application/config';
import { postFor } from '@/features/application/data/posts';
import { termsFor } from '@/features/application/data/terms';
import { readApplicationPreference, writeApplicationPreference } from '@/features/application/local-backup/storage';
import { InvestigationExperience } from '@/features/application/cards/post-specific/investigations';
import { activeSteps, applicationStepPath, parseStep, stepForField, stepTitles, type ApplicationStep } from '@/features/application/steps';
import { loginPath } from '@/features/auth/redirect';
import { ReviewSummary } from './review-summary';
import { totalFee } from '@/features/application/logic/derive';
import { focusApplicationField, useApplication } from './use-application';
import { ApplicationCard, DocumentsCard, PersonalCard, PostsCard } from './application-fields';

export function ApplicationForm({ userId, accountCnic, accountEmail, accountMobile, config }: { userId: string; accountCnic: string; accountEmail: string; accountMobile: string | null; config: ApplicationConfig }) {
  const declaration = termsFor(config.feePerPost);
  const app = useApplication(userId, config, accountEmail, accountMobile);
  const { busy, error, conflict, eligibility, expired, ready, restored, submitted, values } = app;
  const pathname = usePathname();
  const requested = parseStep(pathname.split('/')[2]);
  const applicationSteps = useMemo(() => activeSteps(values.posts ?? []), [values.posts]);
  const step = requested && applicationSteps.includes(requested) ? requested : app.firstIncomplete;
  const index = applicationSteps.indexOf(step);
  const firstIncompleteIndex = submitted ? applicationSteps.length : applicationSteps.indexOf(app.firstIncomplete);
  const initialized = useRef(false);
  const focusPath = useRef('');
  const handledError = useRef<typeof app.fieldAttention>(undefined);

  useEffect(() => {
    if (!ready) return;
    if (!initialized.current) {
      initialized.current = true;
      const lastStep = restored ? parseStep(readApplicationPreference(userId, 'step')) : undefined;
      const desired = requested ?? lastStep ?? app.firstIncomplete;
      const allowed = applicationSteps.includes(desired) && applicationSteps.indexOf(desired) <= firstIncompleteIndex;
      const initial = allowed ? desired : app.firstIncomplete;
      if (requested !== initial) {
        window.history.replaceState(null, '', applicationStepPath(initial));
        return;
      }
    }
    const issue = app.fieldAttention;
    if (issue && handledError.current !== issue) {
      handledError.current = issue;
      const target = stepForField(issue.path);
      focusPath.current = issue.path;
      if (target !== step) {
        window.history.pushState(null, '', applicationStepPath(target));
        return;
      }
    }
    try { writeApplicationPreference(userId, 'step', step); } catch {}
    if (focusPath.current) {
      const field = focusPath.current;
      focusPath.current = '';
      requestAnimationFrame(() => focusApplicationField(field));
    }
  }, [app.fieldAttention, app.firstIncomplete, applicationSteps, firstIncompleteIndex, ready, requested, restored, step, userId]);

  function navigate(next: ApplicationStep, field?: string) {
    app.flush();
    if (next === step && field) {
      focusApplicationField(field);
      return;
    }
    focusPath.current = field ?? '';
    window.history.pushState(null, '', applicationStepPath(next));
    window.scrollTo(0, 0);
  }

  function follow(event: MouseEvent<HTMLAnchorElement>, next: ApplicationStep, field?: string) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    navigate(next, field);
  }

  async function advance() {
    if (step !== 'review' && await app.saveAndContinue(step)) navigate(applicationSteps[index + 1]);
  }
  const eligible = eligibility?.status === 'eligible' || eligibility?.status === 'eligible_with_warnings';
  const selected = values.posts ?? [];
  const labels = selected.map((post) => postFor(post).label).join('; ');
  const fee = formatMoney(app.submittedFee ?? totalFee(selected, config.feePerPost, values.postLicenceStreams));

  return <>
    {expired && <div className="result warn" role="alert">
      Your session has ended. <a href={loginPath(pathname)}>Log in again to save</a> — your changes are kept on this device.
    </div>}
    {restored && <div className="notebox" role="status">
      We restored changes you had not saved yet.
      <button className="btn btn-primary" type="button" disabled={busy || expired} onClick={() => app.save()}>Save now</button>
      <button className="btn btn-outline" type="button" disabled={busy} onClick={() => void app.discardLocal(conflict)}>
        Discard and load saved version
      </button>
    </div>}
    {conflict && <div className="result warn" role="alert">
      Another tab or device saved a newer version of your application.
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => app.save(conflict.application?.version ?? null)}>Keep mine</button>
      <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void app.discardLocal(conflict)}>Load saved version</button>
    </div>}
    {error && <div className="result no" role="alert">{error}</div>}
    <nav className="apply-progress muted" aria-label="Application progress">
      <p>Step {index + 1} of {applicationSteps.length} · {stepTitles[step]}</p>
      <ol>{applicationSteps.map((item, position) => <li key={item}>
        {item === step ? <span aria-current="step">{stepTitles[item]}</span> :
          ready && position <= firstIncompleteIndex ?
            <a href={applicationStepPath(item)} onClick={(event) => follow(event, item)}>
              {position < firstIncompleteIndex && <span aria-label="Completed">✓ </span>}{stepTitles[item]}
            </a> : <span>{stepTitles[item]}</span>}
      </li>)}</ol>
    </nav>
    <p className="muted"><span className="req" aria-hidden="true">*</span> {site.mandatoryFields}</p>
    <form id="appForm" noValidate onSubmit={(event) => event.preventDefault()}
      onChange={(event) => { if (!(event.target instanceof HTMLInputElement && event.target.id === 'declarationAccepted')) app.invalidate(); }}>
      {step === 'personal' && <PersonalCard app={app} accountCnic={accountCnic} config={config} />}
      {step === 'posts' && <PostsCard app={app} feePerPost={config.feePerPost} />}
      {step === 'requirements' && <PostSpecificCard app={app} config={config} />}
      {step === 'documents' && <DocumentsCard app={app} step={index + 1} />}
      {step === 'investigation' && <ApplicationCard step={index + 1} title={stepTitles.investigation}>
        <InvestigationExperience app={app} />
      </ApplicationCard>}
      {step === 'review' && <ApplicationCard step={index + 1} title="Review, Check Eligibility, Declaration & Submit">
        <ReviewSummary values={{ ...app.reviewValues, personal: { ...app.reviewValues.personal, cnic: accountCnic } }} follow={follow} />
        {submitted ? <div className="result ok">
          <h3>Application submitted</h3><a href="/voucher">View voucher</a>
        </div> : <>
          <h3>Check Eligibility</h3>
          <p className="hint">The form checks your age, qualification, technical licence and experience against the advertisement for each post you ticked — before any payment.</p>
          <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={app.check}>Check My Eligibility</button>
          <div aria-live="polite">
            {eligibility?.status === 'incomplete' && <div className="result warn">
              <h3>Form incomplete</h3><p>Please complete these before the eligibility check:</p>
              <ul>{eligibility.incomplete.map((item, index) => <li key={index}>
                <a href={applicationStepPath(stepForField(item.path)) + '#' + item.path}
                  onClick={(event) => follow(event, stepForField(item.path), item.path)}>{item.message}</a>
              </li>)}</ul>
            </div>}
            {eligibility?.status === 'not_eligible' && <div className="result no">
              <h3>You are not eligible for the selected post(s)</h3><p>Against the advertisement:</p>
              <ul>{eligibility.fails.map((item, index) => <li key={index}>{item.message}</li>)}</ul>
              <p style={{ marginTop: 8 }}>Untick the post(s) you do not meet in Step 2, or apply for a different post if you meet its criteria.</p>
            </div>}
            {eligibility?.status === 'eligible_with_warnings' && <div className="result warn">
              <h3>Eligible with a warning — read before paying</h3>
              <ul>{eligibility.warnings.map((item, index) => <li key={index}>{item.message}</li>)}</ul>
              <p style={{ marginTop: 8 }}>You may still submit your application for <b>{labels}</b> (total fee <b>{fee}</b>).</p>
            </div>}
            {eligibility?.status === 'eligible' && <div className="result ok">
              <h3>You are eligible — proceed to submit</h3>
              <p>You meet all the advertised criteria for <b>{labels}</b>. Your total fee is <b>{fee}</b> and your 1Bill voucher number will be shown after you submit.</p>
            </div>}
          </div>
          {eligible && <div>
          <h3>Declaration &amp; Submit</h3>
          <div className="terms" tabIndex={0} aria-label="Terms & Conditions">
            <b>TERMS &amp; CONDITIONS</b>
            <ol>{declaration.terms.map((term) => <li key={term}>{term}</li>)}</ol>
            <b>Note:-</b>
            <ol>{declaration.notes.map((note) => <li key={note}>{note}</li>)}</ol>
            {declaration.sections.map(({ heading, paragraphs }) => <section key={heading}>
              <b>{heading}</b>{paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </section>)}
          </div>
          <div className="checkline">
            <input type="checkbox" id="declarationAccepted" disabled={busy} {...app.form.register('declarationAccepted')} />
            <label htmlFor="declarationAccepted">I have read and agree to the terms &amp; conditions of the advertisement, and I declare that all information and documents given above are true and correct. <span className="req" aria-hidden="true">*</span></label>
          </div>
          <button type="button" className="btn btn-primary" disabled={!values.declarationAccepted || busy || expired} onClick={app.submit}>
            Submit Application
          </button>
          </div>}
        </>}
      </ApplicationCard>}
      {index > 0 && <p className="muted apply-back"><a href={applicationStepPath(applicationSteps[index - 1])}
        onClick={(event) => follow(event, applicationSteps[index - 1])}>Back</a></p>}
      {step !== 'review' && <>
        <button type="button" className="btn btn-primary" onClick={() => void advance()} disabled={!ready || busy || expired}>
          {submitted ? 'Update & Continue' : 'Save & Continue'}
        </button>
        {!submitted && <button type="button" className="btn btn-outline" onClick={() => app.save()} disabled={!ready || busy || expired}>
          Save
        </button>}
      </>}
      <p className="muted" role="status">{ready ? app.status : 'Loading…'}</p>
    </form>
    {app.dialog && <ConfirmDialog busy={app.dialogBusy} error={app.dialogError} close={app.closeDialog}
      save={() => void app.logOutFromDialog(true)} discard={() => void app.logOutFromDialog(false)} />}
  </>;
}

export type ApplicationUI = ReturnType<typeof useApplication>;
