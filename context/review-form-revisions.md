# BASIP application revisions

## Development migration dry run

The read-only command found four existing applications. On apply, it would update all four, retire four draft document rows and retain ten older submitted document rows. No technical certificate needed a path change in this sample.

```text
Dry run (read only)
2ccde6b7-09f3-4376-af3c-4dffd9120fed [submitted] postal address, test centre, legacy submission; keep 5 older document(s)
5555c5d1-1eaa-4efa-989f-b541894f855f [draft] postal address, delete 3 retired draft document(s)
9f391adc-4f29-4ac8-934e-b38e1bdad1b2 [submitted] postal address, academic qualifications, test centre, legacy submission; keep 5 older document(s)
a8ee1618-fd45-44ab-9b5e-7eb2e05c603b [draft] postal address, test centre, delete 1 retired draft document(s)
Rows: 4, 4 changed, 4 draft document(s) removed, 0 certificate(s) moved, 10 submitted older document(s) retained.
```

## Change checklist

| Change | Files | Tests | Status |
|---|---|---|---|
| Client change log, reference precedence, lock and eligibility rules | AGENTS.md, form-spec.md, eligibility-rules.md, backend.md, decisions.md, open-questions.md | Documentation and reference diff | Implemented |
| Required locked photo and retired identity uploads | application-fields.tsx, draft.ts, eligibility.ts, file-fields.ts, locked-fields.ts, 0006_remove_identity_document_locks.sql, ApplicantModal.tsx | Shared schema, PostgreSQL document locks, Chrome personal page | Implemented |
| Permanent address, province-filtered City and Other, district cascade, live temporary address, postal region extraction | cities.ts, address.ts, application-fields.tsx, draft.ts, normalize.ts, service.ts | Shared schema and eligibility, PostgreSQL application service, Chrome happy path | Implemented |
| District test centres, province filter, stable IDs and grouped select | test-centres.ts, test-centers.ts, env.ts, .env.example, env.md, application-fields.tsx | Catalogue and environment tests, PostgreSQL extraction, Chrome Lahore optgroup | Implemented |
| Admin test-centre top 15, province counts and complete sorted table | admin/page.tsx, server/admin/stats.ts, ApplicantModal.tsx, ApplicantsPage.tsx | PostgreSQL statistics tests check counts, order and zero rows | Implemented |
| Multi-licence checkboxes, exclusive None, independent training blocks and files, date rules and locks | derive.ts, draft.ts, eligibility.ts, technical-qualification.tsx, use-application.ts, editable.ts, 0007_lock_technical_licences.sql | Indexed schema and service errors, PostgreSQL locks and file persistence, Chrome multi-licence flow | Implemented |
| Academic marks and CGPA, decimal and total rules, row 1 lock and retired certificates | academics.tsx, draft.ts, eligibility.ts, file-fields.ts, 0008_remove_academic_document_locks.sql | Shared decimal validation, PostgreSQL locks, Chrome CGPA and locked-row checks | Implemented |
| Optional MS Office and supporting experience certificates, removed degrees and older document view | office.tsx, application-fields.tsx, draft.ts, eligibility.ts, ApplicantModal.tsx | Shared optional evidence checks, Chrome optional upload labels and eligibility | Implemented |
| Five routes, progress, independent page validation, Save & Continue, Back, review and field focus | apply/layout.tsx, apply/[step]/page.tsx, steps.ts, schema/pages.ts, application-form.tsx, review-summary.tsx | Shared page schema tests, Chrome signup-to-review, Back, field focus and styles | Implemented |
| Offline continuation, reconnect sync, reload, logout, session expiry and submitted updates | use-application.ts, local-backup/storage.ts, basip-offline.js | Chrome offline reload, pending files, reconnect, logout, session and submitted edits | Implemented |
| Idempotent saved data conversion, old submitted evidence and migration preview | scripts/migrate-form-2026-12-04.ts, migrate-form-2026-12-04.ts, service.ts, ApplicantModal.tsx | Migration unit tests, PostgreSQL legacy edits, development dry run above | Dry run verified |

## Verification

- TypeScript strict check, ESLint with zero warnings, 112 Vitest cases and the production build passed.
- The seven application service integration cases and eight database contract cases passed on local PostgreSQL via PGlite with the committed migrations. The configured environment lacked a separate Neon test branch for the standard database integration command.
- All 15 Chrome tests passed across the full development run and a targeted rerun. The full run timed out during one temporary candidate signup. The rerun passed that submitted-edit test, the B1/B2 submission flow and the style comparisons. The candidate flow uses real development authentication with fixtures for file storage and selected API responses. The voucher test covers the private PDF and receipt workflow.
- Chrome compared the sample card, heading and button styles and captured all five application pages at 375px and 1280px.
- The current migration preview reproduced the four-row summary above. It used read-only mode.
