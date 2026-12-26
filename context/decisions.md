# Architecture decisions

These decisions are accepted for the indicated phase. Record any new dependency and its rationale here before adding it.

| ADR | Decision | Rationale |
|---|---|---|
| 001 | Next.js App Router with strict TypeScript | Use one app structure for the candidate routes and later route handlers, with typed boundaries. |
| 002 | Tailwind CSS v4 utilities without Preflight | Preserve the approved sample’s native defaults, exact CSS and system fonts. |
| 003 | Native form controls and Zod | Preserve native controls and share Zod form validators between browser and API. |
| 004 | Five application pages under /apply/[step] | The December 2026 client revision restores pagination with shared page validation, draft recovery and a final review. |
| 005 | Real Phase 1 user backend | Save and validate candidates’ applications in Neon, store their files in R2 and issue vouchers after submission. |
| 006 | Drizzle ORM in Phase 1 | Define and migrate the Neon schema in TypeScript. |
| 007 | jose for JWT in Phase 1 | Use the same token library for signing and verification. |
| 008 | Native `<select>` controls on mobile | Preserve platform keyboard, touch and assistive-technology behaviour. |
| 009 | Next.js, React, React DOM and their TypeScript types | Provide the App Router runtime, rendering and strict type checking. |
| 010 | PostCSS, Tailwind's PostCSS plugin, ESLint and eslint-config-next | Compile Tailwind v4 and check Next.js and TypeScript conventions with the framework's flat config. |
| 011 | Reference markup and behaviour reused in the browser | Render the checked-in form in `/apply` and the gated style guide. Adapt browser behaviour for configured values, control labels, upload limits and eligibility invalidation while preserving the approved HTML. |
| 012 | Vitest | Run focused tests for pure configuration and form rules on Node. |
| 013 | server-only | Mark the server configuration entry point as unavailable to client components. |
| 014 | JSONB plus extracted columns | Store nested conditional form values in JSONB. Extract locked and searchable values into typed columns for constraints, review and later export. |
| 015 | Neon Pool over WebSocket on Node.js | Use interactive transactions to save application state and issue vouchers atomically. |
| 016 | Signed direct R2 uploads | Upload with progress outside API request bodies. Verify assets before persisting references and provide short-lived viewing links. |
| 017 | UI, API and database locks | The UI explains read-only fields, the API compares locked paths and the database protects extracted fields, document rows and voucher transitions. |
| 018 | Voucher snapshots | Keep the original posts, fee and bank instructions on issued vouchers. Pending vouchers with a demo IBAN and an all-zero account number display the configured payment account when available. |
| 019 | Postgres sequence for voucher numbers | Allocate unique sequential references across concurrent submissions. |
| 020 | Receipt review lifecycle | Issue pending vouchers, accept one receipt and let staff approve or reject it. Audit both decisions and retain the uploaded evidence. |
| 021 | Per-user local backup | Use localStorage for values and IndexedDB for pending files. Restore after refresh or expiry and wipe on explicit logout. |
| 022 | Vitest V8 coverage | Measure and enforce the coverage target for shared eligibility, derived values and submitted-field locks. |
| 023 | Drizzle ORM, Drizzle Kit, Neon serverless, `ws` and `@types/ws` | Generate and apply versioned PostgreSQL migrations and run typed, interactive transactions over the Neon Node.js Pool. |
| 024 | bcryptjs | Hash the admin seed password with the configured bcrypt cost. Reuse the algorithm for candidate sign-in. |
| 025 | `@next/env` and tsx | Load the same local settings as Next.js and run the typed database seed and migration scripts outside the app. |
| 026 | jose | Issue and verify HS256 sessions with the same signer and verifier in the server and Next.js proxy. |
| 027 | React Hook Form and its Zod resolver | Reuse the authentication schemas for browser validation and map server errors to the matching fields. |
| 028 | Playwright | Verify protected navigation, sign-up and logout in a real browser. |
| 029 | AWS S3 client and request presigner | Use Cloudflare R2's S3 API to store files in a private bucket, verify size and signatures, and issue short-lived upload and viewing links. |
| 030 | browser-image-compression and idb-keyval | Convert images locally in a browser worker and retain pending files across reloads using IndexedDB. |
| 031 | @react-pdf/renderer | Render the private, print-ready A4 voucher on the Node runtime using the same voucher data as the HTML preview. The A4 statistics export uses the dashboard aggregate and draws horizontal bars with React PDF Views beside the exact counts. |
| 032 | Admins in a separate table | Candidate sign-up cannot create staff identities. |
| 033 | Separate admin session cookie | Staff and candidate sessions use independent keys, audiences and account lookups. |
| 034 | Recharts | Render responsive, keyboard-accessible bar and line charts with one theme and exact-value HTML tables. |
| 035 | PGlite as test tooling | Exercise migrations and administrative SQL in isolated PostgreSQL without a shared Neon database. |
| 036 | Axe Playwright integration | Run the admin accessibility checks against the rendered Chrome pages and open dialogs. |
| 037 | Derive technical licences from selected posts | Use one shared rule for mandatory B1, B2 and ATC blocks and the B1/B2 alternative. Recover older drafts on read and keep submitted evidence locked. |
| 038 | Candidate authentication uses CNIC | BASIP identifies candidates by CNIC. Keep a unique email for contact. Staff authentication continues to use email. |
| 039 | Candidate recovery uses CNIC and account mobile | The client cannot send email or SMS for recovery. Limit attempts by CNIC and IP, use single-use tokens with a 10-minute default and an HttpOnly SameSite=Strict cookie, and invalidate old sessions after a reset. |
| 040 | Atomic applicant deletion and durable storage cleanup | Require staff confirmation by CNIC and a reason. Reserve payment-record deletions for super admins. Keep account deletion, audit and provider jobs in one database transaction. Unlock document deletion only with a transaction-local setting and retry object removal after commit. |
| 041 | exceljs | Write the unpaid applicants export as a real .xlsx file with text cells for mobile and CNIC, a frozen bold header and an auto-filter. Its streaming writer keeps memory low for 40,000 or more rows. |
| 042 | Closing date as the voucher due date | All vouchers are payable until the end of `NEXT_PUBLIC_CLOSING_DATE` in Asia/Karachi. `due_date` stays a calendar date so no time zone conversion can shift the day. Migration 0020 corrected the vouchers issued with the earlier 14-day rule and 0021 moves all vouchers to the extended date, 2026-12-31. |
