'use client';

import type { ReactNode } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { formatMoney, site } from '@/config/site';
import { PostSpecificCard } from '@/features/application/cards/post-specific/post-specific-card';
import type { ApplicationConfig } from '@/features/application/config';
import { postFor } from '@/features/application/data/posts';
import { termsFor } from '@/features/application/data/terms';
import { totalFee } from '@/features/application/logic/derive';
import { focusApplicationField, useApplication } from './use-application';
import { ApplicationCard, DocumentsCard, PersonalCard, PostsCard, TestCenterCard } from './application-fields';

export function ApplicationForm({ userId, config }: { userId: string; config: ApplicationConfig }) {
  const app = useApplication(userId, config);
  const { busy, error, conflict, eligibility, expired, ready, restored, submitted, values } = app;
  const save = <>
    <button type="button" onClick={() => app.save()} className="btn btn-navy" disabled={!ready || busy || expired}>
      {submitted ? 'Update application' : 'Save'}
    </button>
    <p className="muted" role="status">{ready ? app.status : 'Loading…'}</p>
  </>;
  const eligible = eligibility?.status === 'eligible' || eligibility?.status === 'eligible_with_warnings';
  const selected = values.posts ?? [];
  const labels = selected.map((post) => postFor(post).label).join('; ');
  const fee = formatMoney(totalFee(selected, config.feePerPost));

  return <>
    {expired && <div className="result warn" role="alert">
      Your session has ended. <a href="/login?next=/apply">Log in again to save</a> — your changes are kept on this device.
    </div>}
    {restored && <div className="notebox" role="status">
      We restored changes you had not saved yet.
      <button className="btn btn-navy" type="button" disabled={busy || expired} onClick={() => app.save()}>Save now</button>
      <button className="btn btn-outline" type="button" disabled={busy} onClick={() => void app.discardLocal(conflict)}>
        Discard and load saved version
      </button>
    </div>}
    {conflict && <div className="result warn" role="alert">
      Another tab or device saved a newer version of your application.
      <button type="button" className="btn btn-navy" disabled={busy} onClick={() => app.save(conflict.application?.version ?? null)}>Keep mine</button>
      <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void app.discardLocal(conflict)}>Load saved version</button>
    </div>}
    {error && <div className="result no" role="alert">{error}</div>}
    <form id="appForm" noValidate onSubmit={(event) => event.preventDefault()}
      onChange={(event) => { if (!(event.target instanceof HTMLInputElement && event.target.id === 'declarationAccepted')) app.invalidate(); }}>
      <PersonalCard app={app} config={config} save={save} />
      <PostsCard app={app} feePerPost={config.feePerPost} save={save} />
      <PostSpecificCard app={app} recruitmentYear={config.recruitmentYear} save={save} />
      <DocumentsCard app={app} save={save} />
      <TestCenterCard app={app} />
      {submitted ? <div className="result ok">
        <h3>Application submitted</h3><a href="/voucher">View voucher</a>
      </div> : <>
        <ApplicationCard step={6} title="Check Eligibility">
          <p className="hint">The form checks your age, qualification, technical licence and experience against the advertisement for each post you ticked — before any payment.</p>
          <button type="button" className="btn btn-navy" disabled={!ready || busy} onClick={app.check}>Check My Eligibility</button>
          <div aria-live="polite">
            {eligibility?.status === 'incomplete' && <div className="result warn">
              <h3>Form incomplete</h3><p>Please complete these before the eligibility check:</p>
              <ul>{eligibility.incomplete.map((item, index) => <li key={index}>
                <a href={'#' + item.path} onClick={(event) => { event.preventDefault(); focusApplicationField(item.path); }}>{item.message}</a>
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
        </ApplicationCard>
        {eligible && <ApplicationCard step={7} title="Declaration & Submit">
          <div className="terms" tabIndex={0} aria-label="Terms & Conditions">
            <b>Terms &amp; Conditions (from the BASIP advertisement):</b>
            <ol>{termsFor(config.feePerPost, site.currencyLabel).map((term) => <li key={term}>{term}</li>)}</ol>
          </div>
          <div className="checkline">
            <input type="checkbox" id="declarationAccepted" disabled={busy} {...app.form.register('declarationAccepted')} />
            <label htmlFor="declarationAccepted">I have read and agree to the terms &amp; conditions of the advertisement, and I declare that all information and documents given above are true and correct. <span className="req" aria-hidden="true">*</span></label>
          </div>
          <button type="button" className="btn btn-navy" disabled={!values.declarationAccepted || busy || expired} onClick={app.submit}>
            Submit Application
          </button>
        </ApplicationCard>}
      </>}
    </form>
    {app.dialog && <ConfirmDialog busy={app.dialogBusy} error={app.dialogError} close={app.closeDialog}
      save={() => void app.logOutFromDialog(true)} discard={() => void app.logOutFromDialog(false)} />}
  </>;
}

export type ApplicationUI = ReturnType<typeof useApplication>;
export type CardSave = { app: ApplicationUI; save: ReactNode };
