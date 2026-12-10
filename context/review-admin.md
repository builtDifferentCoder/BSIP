# BASIP admin review

## Acceptance checks

| Check | Evidence | Status | Note |
|---|---|---|---|
| A1 Separate staff identities | [Schema](../src/server/db/schema.ts#L29), [migration test](../src/server/db/admin-migration.test.ts) | Implemented | The migration preserves admin IDs and voucher verifier references. |
| A2 Staff-only creation | [Admin routes](../src/app/api/admin/admins/route.ts), [route checks](../tests/admin/security.spec.ts) | Implemented | Staff creation checks both identity tables and audits the new account. |
| A3 Seed, guard and warning | [Seed guard](../src/server/db/seed.ts), [admin layout](../src/app/admin/layout.tsx), [workflow checks](../tests/admin/workflow.spec.ts) | Implemented | The development example seeds `superadmin@gmail.com`. Production rejects the default and passwords under 12 characters. |
| A4 Receipt decisions | [Conditional update](../src/server/admin/applicants.ts), [workflow checks](../tests/admin/workflow.spec.ts) | Implemented | Approval records the verifier and verification time. Both decisions retain the receipt and write an audit record in the same transaction. Another review attempt returns 409. |
| A5 Applicant statuses and counts | [Joined list](../src/server/admin/applicants.ts#L51), [applicant page](../src/features/admin/ApplicantsPage.tsx#L83) | Implemented | Includes registered candidates without a submitted application. Status counts respect the active search and filters. |
| A6 Application detail | [Detail service](../src/server/admin/applicants.ts#L148), [detail dialog](../src/features/admin/ApplicantModal.tsx#L139) | Implemented | Read-only account, application, documents, voucher and edit history. |
| A6b Receipt review queue | [Tile layout](../src/features/admin/ApplicantsPage.tsx), [payment panel](../src/features/admin/VoucherVerificationPanel.tsx) | Implemented | Unverified now opens as a table with receipt preview and decision actions. Full application details open when staff select the candidate. |
| A7 Dashboard statistics | [SQL aggregates](../src/server/admin/stats.ts#L24), [statistics fixture](../src/server/admin/stats.test.ts) | Implemented | Covers the charts, both post categories, totals and local-time registration buckets. The staff-only PDF export uses the same aggregate. |
| A8 Shared palette | [Chart theme](../src/features/admin/charts/theme.ts), [palette test](../src/features/admin/charts/theme.test.ts) | Implemented | Status badges and the status chart share their status colors. |
| A9 Sample design | [Admin layout](../src/app/admin/layout.tsx), [sample styles](../src/app/globals.css) | Reviewed | The admin pages reuse the candidate header, cards, tables, controls, status boxes and voucher preview. The requested 1200px wrap accommodates tables and charts. |

## Security checks

| Check | Evidence | Result |
|---|---|---|
| Staff session required | [Route wrapper](../src/server/auth/with-route.ts), [route matrix](../tests/admin/security.spec.ts) | All protected endpoints use the staff guard. The login endpoint accepts credentials without an existing session and applies its own throttle. |
| Candidate and staff sessions are separate | [Token validation](../src/server/admin-auth/jwt.ts), [staff lookup](../src/server/admin-auth/session.ts#L24), [JWT tests](../src/server/admin-auth/jwt.test.ts) | Separate cookie names, signing keys, audiences and account tables. Password changes invalidate older staff tokens. |
| Search is parameterized | [Applicant query](../src/server/admin/applicants.ts#L51), [query tests](../src/features/admin/applicants.test.ts) | Drizzle binds input separately from SQL and escapes the LIKE metacharacters. |
| Account listing omits hashes | [Staff query](../src/server/admin-auth/service.ts), [response check](../tests/admin/security.spec.ts) | Staff responses select the display fields explicitly. |
| Documents and receipts are private | [Staff delivery links](../src/server/admin/applicants.ts), [audit helper](../src/server/admin-auth/audit.ts) | Staff delivery links expire within ten minutes. Responses use no-store and the audit rows carry stable IDs without delivery URLs. PDF receipts open inline using their signed object URL. |
| Audit events | [Authentication and account writes](../src/server/admin-auth/service.ts), [receipt review](../src/server/admin/applicants.ts) | Successful login, staff creation, password changes, applicant views, approvals, rejections, verification of rejected payments and statistics exports write audit records. |

## Query performance

The [load script](../scripts/seed-load.ts) seeds 20,000 synthetic candidates and runs `EXPLAIN ANALYZE`. Early runs exceeded 200 ms. The review added [registration and receipt queue indexes](../drizzle/0004_admin_review_indexes.sql), separated the unfiltered tab totals from the page sort, and combined the district, province and centre aggregates.

| Query | Final native PostgreSQL time |
|---|---:|
| All applicants | 71.58 ms |
| Unverified tiles (previous layout) | 122.54 ms |
| Applicant search with post and centre filters | 108.73 ms |
| 30-day dashboard | 134.31 ms |
| All-time dashboard | 147.09 ms |

These timings use an isolated native PostgreSQL instance. The load command uses PGlite and flags timings above 200 ms. That runtime exceeded the threshold on the test host during a concurrent application build.

## Automated verification

The production build, TypeScript and ESLint passed. The isolated PostgreSQL integration suite passed all 16 tests. The [direct admin route test](../src/server/admin/admin-routes.test.ts) exercises protected routes with anonymous and candidate sessions, a candidate token in the staff cookie, a staff token in the candidate cookie, signed receipt delivery, concurrent review attempts and audit events for approval and rejection.

The [Chrome admin tests](../tests/admin) cover staff login, logout, account creation, throttling, the default-password warning, chart navigation, receipt zoom and rotation, approval, rejection and the candidate's payment confirmation. Receipt links and PDF rendering were exercised with isolated fixtures.

## Accessibility

The [axe checks](../tests/admin/accessibility.spec.ts) reported zero WCAG 2 and 2.1 A/AA violations on admin login, the dashboard, applicants with the detail dialog open, and the staff list. The review fixed low-contrast links in the dashboard tables by inheriting the sample table header's foreground color.
