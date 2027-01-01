# Backend specification

This file defines the server contract for the candidate and admin portals. [Form spec](form-spec.md) defines the fields and presentation. [Eligibility rules](eligibility-rules.md) defines routing outcomes and messages. [Environment](env.md) lists deployment settings.

## A. Stack

Use Next.js App Router route handlers on the Node.js runtime. Drizzle uses the `drizzle-orm/neon-serverless` adapter and a reusable Neon Pool over WebSocket for interactive transactions. Use the `ws` WebSocket constructor in Node. Run Drizzle Kit migrations against `DATABASE_URL_UNPOOLED`. Use jose with HS256 for JWTs, bcryptjs for password hashes, the AWS S3 SDK for private R2 uploads and delivery, and `@react-pdf/renderer` for voucher and admin statistics PDFs. Deploy the application to Vercel.

## B. Database

Database names use snake_case. TypeScript uses camelCase. Times use timestamp with time zone unless the column is explicitly a date. Optional evidence, extracted fields and receipt data can remain empty until their corresponding event. Keep JSONB validated against the shared schema.

| Table | Columns and constraints |
|---|---|
| `users` | `id` UUID primary key. `cnic` char(13) unique. The format constraint accepts exactly 13 digits starting with 1–9. `email` text unique for contact, stored trimmed and lowercased. `mobile` char(11) for contact and recovery. `password_hash`, `full_name` text. `token_version` integer default 0, nullable `password_changed_at`, `created_at`, `updated_at`. |
| `password_reset_tokens` | UUID primary key, candidate FK with cascade on deletion, unique SHA-256 digest in `token_hash` char(64), expiry, nullable use time, creation time and request IP. Index by candidate and use time. |
| `password_reset_attempts` | UUID primary key, normalized CNIC, IP, success and throttle flags, and creation time. Indexes by CNIC and time and by IP and time. The throttle flag keeps refused requests out of the CNIC's failed-verification count. |
| `admins` | Separate staff identity table with UUID primary key, normalized unique email, full name, password hash, super admin label, creator FK, timestamps and last login. |
| `admin_login_attempts` | Independent login throttle records. |
| `admin_audit_log` | Admin FK, action, target type and ID, JSON metadata, IP, creation time. |
| `applications` | `id` UUID primary key. `user_id` UUID unique FK to `users`, ON DELETE RESTRICT. `status` enum `application_status('draft','submitted')`, default `draft`. `version` int default 1 for optimistic concurrency. `data` JSONB holds the form values excluding files and client-derived totals. At submission populate extracted `full_name`, `father_name`, `date_of_birth` (date), `cnic` (char(13)), `gender`, `domicile`, `test_centre`, `province`, `district`, `posts` (text[]), `fee_per_post` and `fee_total` (int), `declaration_accepted_at`, and `submitted_at`. Track `last_saved_at`, `created_at`, and `updated_at`. A partial unique index on `cnic` applies where `status = 'submitted'`. |
| `application_documents` | `id` UUID primary key. `application_id` FK to `applications`. `field_path` text (for example `personal.photo`, `academics.0.certificate`, `techExperience.orgs.2.certificate`, `documents.degrees`). `position` int default 0, with different positions for multiple files. `storage_key`, `content_type`, `storage_legacy`, `original_filename` text. `bytes` int and `created_at`. Unique on `(application_id, field_path, position)`. |
| `vouchers` | `id` UUID primary key. `voucher_no` text unique. `application_id` UUID unique FK to `applications`. `user_id` FK to `users`. `status` enum `voucher_status('pending','unverified','verified','rejected')`, default `pending`. `amount`, `fee_per_post` int. `posts` text[] snapshot. `bank_snapshot` JSONB with bank name, account title, account number, IBAN, branch and branch code. `issued_at`, `due_date`, `receipt_key`, `receipt_content_type`, `receipt_filename`, `receipt_bytes`, `storage_legacy`, `transaction_ref` (unique when non-null), `paid_amount` int, `paid_on` date, `payment_channel`, `receipt_submitted_at`, `rejection_reason` (nullable text), `verified_at`, `verified_by` FK to `admins`, `created_at`, `updated_at`. |
| `application_edits` | `id` primary key. `application_id` FK to `applications`, `user_id` FK to `users`, `changed_paths` text[], `before` and `after` JSONB for the changed paths, and `created_at`. |
| `pending_storage_deletions` | Holds provider keys independently of candidate accounts until removal succeeds. Stores the provider, creation time, attempts and a generic last error. |
| `pending_asset_deletions` | Stores the owner, storage key, legacy flag and creation time for files removed by a committed application write. Only R2 keys are sent to the bucket for deletion. |
| `login_attempts` | `id` primary key. `cnic`, `ip`, `succeeded` bool, `created_at`. Count failed attempts using the normalized CNIC and incoming IP. |
| `site_counters` | `key` text primary key, `count` bigint default 0 and `updated_at`. Migration 0019 adds the `home_visits` row. No personal data is stored. |

Use the Postgres `voucher_no_seq` sequence, formatting the prefix, issue year and padded sequence as `{VOUCHER_PREFIX}{YYYY}-{6-digit zero-padded sequence}`. Example `BASIP-VCH-2026-000042`. Compute and snapshot the posts, fee and bank details from trusted server data at issuance. Set `due_date` to `NEXT_PUBLIC_CLOSING_DATE`, a calendar date payable until the end of that day in Asia/Karachi. When the closing date moves, a migration updates the vouchers already issued. `0021_voucher_due_date_31_dec` sets them all to 2026-12-31. Issue the voucher in the same transaction that submits the application. Check the version when saving a draft. Lock submission so concurrent submissions cannot issue multiple vouchers. After submission, compare locked paths and put any submitted edit and its audit row in the same transaction.

## C. Voucher lifecycle

| Status | Meaning |
|---|---|
| `pending` | The voucher was issued and is treated as unpaid. |
| `unverified` | The user has uploaded a receipt and admin verification is pending. |
| `verified` | A Phase 2 admin verified the receipt. |
| `rejected` | An admin rejected the receipt. The uploaded evidence stays on the voucher and the candidate sees the rejection reason while the voucher is rejected. Staff can subsequently verify the payment. |

The Phase 1 user transition is `pending` → `unverified`. Validate the owned voucher is pending, the transaction reference is unique, the paid amount meets or exceeds the voucher amount, the date of payment is on or after issuance and on or before today, and the channel and receipt are valid. Set the receipt fields and transition in one conditional update. A second receipt returns 409. Show the due date from the voucher. Phase 1 accepts receipts after that date. The voucher preview and PDF share a view built from the persisted snapshot. Every voucher copy (preview, both PDF copies and admin tiles) ends with the important note from `src/features/voucher/presentation.ts`, which also appears above the receipt upload form while the voucher is pending. Both PDF copies must still fit on one A4 page. If a pending voucher has a demo IBAN and an all-zero account number, the shared view displays the configured receiving account when available. Generate the private PDF on the Node runtime, return it as `{voucher_no}.pdf`, and prevent caching.

Receipt dates use Pakistan time. The submitted receipt is read-only and its viewing link expires. A picked receipt file can be recovered by the same user after reload until the server records it or the user logs out.

## D. Fields locked after submission

Migration 0013 leaves `personal.photo` as the sole document lock. The API enforces the test-centre deadline and returns `403 LOCKED_FIELD` after it.

The shared list in `src/features/application/locked-fields.ts` is the code contract. Enforce read-only UI, API path comparisons, and database triggers for extracted columns, locked document paths, and voucher transitions. Read the application status and previous values from stored data when enforcing a lock.

| Area | Locked fields |
|---|---|
| Identity | Full name, passport-size photograph, father/husband name, date of birth, CNIC number; gender and domicile. |
| Posts and fee | Posts applied for across all groups, selected `postLicenceStreams`, fee per category and total fee. The preferred test centre is editable until the configured closing date inclusive in Asia/Karachi. |
| Eligibility basis | Religion, disability, quota, relevant qualification, all saved academic rows in their original order, `technical.qualifications`, PCAA holder, number and validity, and driving licence type. A change to a governing option must not clear or rewrite locked data. |
| Declaration | Declaration acceptance, submission status and time. |
| Payment | Voucher contents and snapshots. The one-time receipt fields and permitted status transitions follow Section C. Admin verification fields belong to Phase 2. |

The account CNIC is read-only from the start. Other fields are editable before submission. After submission, passport number, mobile, email, postal address (permanent address, tehsil, province, city, district and temporary address), experience, investigation experience/courses/additional information, MS Office and Card 4 documents stay editable. Candidates can append academic rows, which are editable and removable until saved. The server compares the saved prefix, validates appended rows and audits additions. The server revalidates other edits and reruns eligibility, allowing stored legacy centre labels and missing historical locked training or academic details on migrated submissions. Reject incomplete or ineligible edits; write `application_edits` for successful changes.

In the application trigger, block updates to extracted locked values and reverting `submitted` to `draft`. In the document trigger, reject inserts, edits, moves or deletions involving locked `field_path` rows once the parent is submitted. Save the required documents before flipping the application to `submitted` in the same transaction. Keep the SQL path list synchronized with the shared list. In the voucher trigger, protect issued values, including amount, posts, due date and bank details. Record the receipt fields only in the transition to `unverified`. Rejection requires a reason. Verification from `unverified` or `rejected` records the time and an admin user. The rejection reason stays on the voucher after verification. All six tables maintain `updated_at` on update.

## E. API routes

Use shared Zod schemas for JSON inputs. Errors have the shape `{ error: { code, message, fields?: [{ path, message }] } }`. The PDF route returns a binary response on success and the same JSON error envelope on failure.

| Method and route | Contract |
|---|---|
| `POST /api/auth/signup` | Closed by default. Same-origin requests return 403 `REGISTRATION_CLOSED` before reading registration fields or accessing the database. When explicitly open, register the candidate and start a session. Duplicate CNIC or email returns 409. |
| `POST /api/auth/login` | Accept `{ cnic, password }`, enforce the CNIC/IP throttle and start a session. Invalid credentials return the same generic message. |
| `POST /api/auth/logout` | Clear the session cookie. |
| `GET /api/auth/me` | Read the current session and user. |
| `POST /api/auth/password/verify` | Match the CNIC and registered mobile, throttle verification attempts, and set a reset cookie on success. |
| `POST /api/auth/password/reset` | Consume a valid reset cookie, change the candidate password and clear both candidate cookies. |
| `GET /api/application` | Return the current user's application or null, its documents with short-lived signed URLs, and its voucher. |
| `PUT /api/application/draft` | Save a draft with the lenient schema and version. Return 409 on version conflict or if the application is submitted. Return the server copy on version conflict. |
| `POST /api/application/submit` | Run full validation, eligibility and declaration checks. Store extracted fields and issue the voucher in one transaction. Return the voucher. |
| `PATCH /api/application` | Update editable fields after submission. Return 403 `LOCKED_FIELD` and the field paths for any attempted locked edit. |
| `POST /api/uploads/sign` | Sign one validated file field. Reject locked fields and sign receipts only for a pending voucher owned by the user. |
| `GET /api/vouchers/me` | Return the current user's voucher. |
| `GET /api/vouchers/me/pdf` | Stream the owned voucher PDF as a private download from the Node runtime. |
| `POST /api/vouchers/me/receipt` | Verify the owned pending voucher and receipt, then transition to `unverified`. |
| `POST /api/visits/home` | Public. Add one homepage visit in a single atomic statement and return `{ count }`. Obvious bots and requests without a matching Origin or Referer get the current count without adding to it. A database failure returns 200 with a null count, which hides the line. The count appears only on the homepage. |

Application write requests send `{ values, version }`. Draft saves require `version`, with `null` for the first save. Submit and post-submit edits accept an optional version. GET, draft saves and post-submit edits return `{ application, documents, voucher }`. A stale write includes the latest view in the error's `current` property. Submitted applications hold file references in the documents table, and read responses place freshly signed references back into the form values.

## F. Authentication and security

- Issue the JWT only in an httpOnly cookie with Secure in production, SameSite=Lax and Path=/, using the configured name and lifetime. Keep the JWT out of browser storage and response bodies. Load the current candidate from the DB during session validation.
- Candidate sign-up and login issue a `tv` claim matching `users.token_version`. Treat an absent claim as version zero. A mismatch rejects the session and expires its cookie when handling a writable response.
- Candidate recovery checks the registered account mobile with a constant-time comparison, including a dummy comparison for missing accounts. The public routes enforce Origin. A verification transaction serializes limits by IP and CNIC. Count all recorded attempts by IP and actual failed verifications by CNIC within the configured window. An incomplete or incorrect identity returns the same response for every well-formed pair.
- Verification revokes older reset tokens and issues a random, single-use token in a separate HttpOnly cookie with Secure in production, SameSite=Strict and Path=/api/auth/password. Store only its digest. Redemption claims the unexpired token, changes the password and increments the candidate session version in one transaction. It also consumes any remaining tokens for the candidate. Application and payment records stay intact.
- Use the shared route wrapper for authorization policy, validation, formatting errors and the Origin check. Every protected route or service verifies the session. The Next.js proxy is the first gate. Enforce the `NEXT_PUBLIC_APP_URL` origin on every mutating route.
- Scope reads and writes to the session user. Request bodies never select the acting user or application. Recompute fee, eligibility, application state and voucher state on the server. Replace any submitted form CNIC with the verified account CNIC on every application write. Keep CNIC out of JWT claims. Sign-up creates a candidate. The idempotent seed and authenticated admin management create staff accounts.
- Candidate sign-up, login and recovery remove dashes and spaces, require 13 digits, and reject a leading zero. Admin search uses the same normalization and supports partial CNIC matches.
- Throttle candidate login per normalized CNIC and IP. Staff login still uses the email and IP. Record all attempts. Return generic credential errors and omit stack traces and secrets from responses.
- Serialize login checks and attempt recording using a transaction-scoped lock for the login identifier and IP pair. On Vercel, use the platform's client IP header. At a direct local origin, use the local bucket.
- Keep the R2 bucket private. Scope each object to its candidate and field, and verify metadata and the actual file signature before saving.

## G. Direct uploads

The browser requests a presigned PUT, sends the file directly to R2 with progress, then submits its object key and original filename. The server authenticates the request and verifies the object with HEAD and a ranged GET before storing trusted metadata. Removed or replaced editable files are queued for deletion after commit. Locked files stay intact.

Request a signature with the field path, original filename, MIME type and bytes. Send the returned Content-Type header and let the browser set Content-Length. The signed URL binds both headers. Keys use the configured prefix, the candidate UUID, and a field slug with a random UUID. Generate expiring GET URLs with inline or attachment disposition on authorized reads.

Record obsolete saved assets in the same transaction as the replacement. After commit, check that the asset is still unreferenced and delete it with its stored resource and delivery types. Retain unconfirmed deletions for another attempt on a later application load or successful write.

## H. Local backup and sessions

Store unsaved form values with `updatedAt` and the server version in localStorage and picked file blobs in IndexedDB. Scope both to the authenticated user. On load, restore the matching user's local backup if newer than `last_saved_at`, and tell the user it was restored. Clear successful save/submit backups once the server holds their content. Keep unsaved values and files through refresh, going offline, version conflicts, and session expiry. After expiry, restore only after the same user signs in.

Explicit logout wipes all app keys and files, cached session info and in-memory form state across open tabs. If there are unsaved changes, offer “Save and log out”, “Log out without saving” and “Cancel”. A failed save leaves the dialog open and keeps the local backup. [Project flow](project.md#logout-and-expiry) defines the user-facing behavior.

After an online visit to the application, a service worker retains the page shell and its static assets for offline reloads. Application API responses and uploaded documents are excluded from the worker cache. Save & Continue can queue a draft write offline. Reconnect retries the queued write with the stored server version. Logout clears the shell cache, last step, and application backups.

## I. Server verification

The shared domain lives under `src/features/application/`. Browser and server construct `draftSchema(config)`, `submitSchema(config)` and `receiptSchema(config)` from trusted settings and explicit ISO calendar dates. Drafts omit unanswered fields. The server fills empty contact fields from the candidate account and requires both on writes. The browser keeps picked files separately as `LocalFile` values until the direct upload succeeds. Run `normalizeForPosts` on parsed values for a clean write payload. Use `deriveApplicationTotals` for age, aggregate experience and fee, which the write schemas do not accept from the browser. The server recomputes same-as-permanent temporary addresses and date-based experience at normalization.

- On save and submit, trim and strictly parse objects. Reject unknown keys and supplied values outside authoritative choices, including post keys, province-linked city and district values, test-centre IDs, relevant qualifications, licence category, software names, courses, investigation counts, sector, gender, driving licence and receipt payment channel.
- Accept B1 and B2 streams only for the two selected B1/B2 posts. Each selected stream-based post must have at least one stream. Validate the current single technical qualification on writes. Preserve historical submitted qualifications and streams during edits.
- Recover earlier drafts into qualification rows and trim empty organisation and aircraft rows. Strip the retired upload references. The document bundle remains editable. The next save removes obsolete files through the existing deletion queue. Submitted records retain historical blocks and attachments, and those fields remain locked during editable updates.
- Normalize inactive blocks and derived values on the server. Strip values and document rows for hidden blocks before storing. Remove their draft assets after commit. Derive age, experience totals and fees from validated inputs and trusted configuration.
- Save uses the draft schema and allows incomplete fields. Submit requires full validation, required evidence, declaration acceptance, and server eligibility. Run the same shared validation and eligibility after submitted edits. Only eligible results with or without warnings can submit.

## J. Image compression

Compress JPG, JPEG and PNG in the browser before uploading or backing up a picked file. Convert to JPEG, respect EXIF orientation and remove metadata, including EXIF/GPS. Limit the long edge by field type with defaults of 800px for passport photographs and 2000px for documents and CNIC images. Start at quality 0.8. When above the configured target (500 KB by default), step down the quality with a floor of 0.6. PDFs are size-checked. Keep the original filename as metadata.

## Admin contract

Staff use a separate cookie, signing secret and JWT audience. The admin APIs cover authentication, staff management, applicants, voucher verification and statistics. Audit successful logins, staff creation, password changes, applicant views, receipt review, the statistics export and the unpaid applicants export. Never store passwords, tokens or signed links in the audit log.

Copy existing staff identities from users before moving the verifier foreign key. On submit and submitted edits, index the test centre and postal province and district. Store specified district text for Other. Verification requires both the verifier and timestamp in the transition update.

| Admin route | Contract |
|---|---|
| POST /api/admin/auth/login | Check credentials and throttle; update last login and audit. |
| POST /api/admin/auth/logout | Clear the staff cookie only. |
| GET /api/admin/auth/me | Return the current staff identity. |
| GET, POST /api/admin/admins | List public staff fields or create an admin. |
| POST /api/admin/account/password | Change the current admin password and refresh the session. |

Only admin login is public. The cookie is HTTP-only, SameSite=Strict, Secure in production and scoped to /. The JWT requires the basip-admin audience and admin kind. Each protected request checks the staff record and password revision. Password changes invalidate previous tokens. The seeded default password triggers a warning on every protected page.

### Applicant review

The applicant API uses parameterized joined pagination with matching status counts in one statement. The filters narrow both the rows and tab counts. The Unverified tab shows a table ordered by oldest receipt. Selecting a candidate opens the read-only application and audits the view. Staff can use View receipt on a row to open a separate dialog. The protected GET `/api/admin/vouchers/[voucherId]/receipt` issues a short-lived receipt link on demand.

GET `/api/admin/exports/unpaid-applicants.xlsx` requires a staff session and downloads submitted applications whose voucher is `pending`, one row per applicant, oldest submission first. One query loads the rows. Mobile (the application's number, or the account's when it is empty) and CNIC are text cells, the amount is a number and the submission time is an Asia/Karachi date cell. The response uses `Cache-Control: no-store` and audits `export.unpaid` with the row count.

### Applicant deletion

`DELETE /api/admin/applicants/[userId]` requires an admin session, a matching Origin, a `reasonCode` (`FEE_NOT_PAID`, `FEE_NOT_VERIFIED`, `FAKE_SLIP` or `OTHER`, labelled in `src/features/admin/reasons.ts`, which the reject dialog shares), a trimmed 10–500 character `reasonText` only and always with `OTHER`, and the applicant's matching CNIC. Any other body returns 422. Any admin may delete a Not submitted or Pending applicant without a receipt. Only super admins can delete applicants with a receipt or a voucher in Unverified, Verified or Rejected status. The admin page offers Delete only on the All tab, in the table and in the applicant details opened from it.

One transaction sets `SET LOCAL basip.admin_delete = 'on'`, locks the candidate account, application and voucher rows, checks permissions and CNIC, and records storage keys and an `applicant.delete` audit entry. It deletes edits, documents, vouchers, the application, recovery tokens, the candidate's superseded-asset queue and auth attempts before deleting the account. The audit retains the `reasonCode` and `reason` (the option label, or `Other: …` with the text), candidate name, last four CNIC digits, and a brief voucher and submission summary. The document trigger allows locked-row deletion only while the transaction-local flag is on. Voucher lifecycle checks continue to govern inserts and updates. Existing candidate sessions fail when the account lookup finds no row. Deletion depends on migration `0018_admin_delete_applicant` (the `pending_storage_deletions` table and the flag check in the document trigger); run `pnpm db:migrate` before deploying it. When the transaction fails, the server logs only the Postgres error code, table, constraint and a redacted message (never query parameters or `detail`) and returns the unchanged 500 message.

After commit, R2 removal is attempted. Files the provider could not remove stay queued, and the API reports how many remain for the request. The admin-only `POST /api/admin/maintenance/storage-deletions/retry` requires a matching Origin and handles up to 200 entries. Legacy Cloudinary keys stay queued for the offline retry script. Use `node --conditions=react-server --import tsx scripts/retry-storage-deletions.ts` for a dry run, then add `--apply` to retry a batch. The script reads the configured direct database URL and uses the legacy migration credentials for legacy object removal.

### Voucher review

The staff-only POST `/api/admin/vouchers/[voucherId]/verify` accepts an empty JSON object and the POST `/api/admin/vouchers/[voucherId]/reject` requires a `reasonCode` from the same list as applicant deletion, with a trimmed 10–500 character `reasonText` only and always with `OTHER`. Any other body returns 422. Both require a matching origin and conditionally update only `unverified` vouchers. The voucher stores the option label, or only the written text for `OTHER`. The `voucher.reject` audit entry records the `reasonCode` and the stored text. POST `/api/admin/vouchers/[voucherId]/verify-rejected` accepts an empty JSON object, requires a matching origin and conditionally verifies only `rejected` vouchers. It records the verifier and timestamp and audits `voucher.verify_rejected` in the same transaction. A voucher in the wrong state returns 409. Rejected vouchers retain their receipt fields, appear in their own admin tab and expose the reason to the candidate until verified. The rejection reason is retained for staff after verification. The admin PDF uses the candidate voucher view and renderer. Staff can open the signed PDF inline. The verification tile embeds a PDF on desktop.

### Admin reports

The staff-only GET `/api/admin/reports/eligibility` downloads a UTF-8 CSV for manual review with one row per application with a submission timestamp. This export always includes all submitted candidates regardless of page filters or payment status. It includes unmasked identity and contact fields, date of birth, age at the configured closing date (otherwise the current portal date), domicile, quota, post requirements and streams, qualifications, licences, experience, skills, test location, document presence and voucher details. Numbered columns preserve every academic and job row. General, technical and investigation totals use the shared rules and remain separate from ATC duration. The export does not decide eligibility, change records or include storage keys or file URLs. The download is audited with the report name, submitted scope and row count.

Excel downloads use frozen headers, filter controls, alternating row shading and wrapped text. Candidate sheets keep mobile and masked CNIC values as text, display each post on a separate line, and store the Pakistan submission day as an Excel date. Contact sheets hide unused template columns while retaining all 36 fields. Candidate CSV downloads use hyphenated mobile and CNIC values to preserve leading zeros and avoid scientific notation in Excel. Messaging CSVs retain international numbers and all template columns.

The Candidate downloads section serves GET `/api/admin/reports/template` through the admin guard. Current filters intersect with submitted_at present and the selected payment group. Verified means a verified voucher. Submitted sheets exclude verified payments and include missing, pending, unverified and rejected vouchers. The combined XLSX contains the six supplied tabs in template order. Each candidate, centre and messaging sheet is also available separately in XLSX or UTF-8 CSV. The workbook retains the supplied 25-city tagging key on the verified counts sheet. Both matrices group Sukkar under Sukkur and Islamabad/Rawalpindi under Islamabad / Rawalpindi. Unknown historical cities appear under Unmapped.

Candidate lists default to one row per applicant with posts, categories and payment details. Compact lists omit identity numbers and payment fields. Per-post lists repeat the application fee and must not be summed. Only detailed and per-post candidate CSVs contain full CNICs in these downloads. Excel masks all but the last four digits. Contact files keep the 36 template headings, store the registered name intact, and use the first phone column for a validated international mobile. No messages are sent. Each download records report.export with report, format, filters and data row count, excluding headings and the static mapping.

The first table and `report=centres` CSV follow the supplied Test Center Wise Candidate Information sheet. The CSV begins with a title and header. Test city is the saved choice. Test Center is a report-only grouping in sheet order (Islamabad/Rawalpindi, Karachi, Lahore, Multan, Peshwar, Sukkar). Include configured cities with zero counts and retain unmatched historical cities under Unmapped. Each group ends with a submitted (verified) subtotal and blank category cells. The final Total includes all categories. Count submitted applications once per city and once per matching category, including both selected streams. The existing payment breakdown remains expandable.

Checkbox changes and reset update the URL and refresh both reports automatically. Downloads are unavailable while new results load.

Optional `category` and `post` parameters accept comma-separated lists of distinct fee category names and catalogue post keys respectively. Match any choice within each list and require the same post to satisfy both lists. Use actual B1/B2 streams. Category totals include only matching fee lines. Multi-post qualification, candidate details and candidate fees retain all posts within the selected technical or non-technical type for each matching application.

Staff use `/admin/reports` and GET `/api/admin/reports?report=categories` or `report=multiple-posts` for CSV. Both accept optional flags set to `1` (multiple, submitted, paid, unpaid, rejected, technical, nontechnical). All flags intersect. Submitted uses submitted_at. Paid requires verification. Unpaid includes missing vouchers, pending, unverified and rejected. Post type filters narrow the selected posts before counting distinct keys and calculating fees. Both types together match no post.

Use feeBreakdown categories (including ATS for ATC) with the stored voucher or application rate and the configured rate for drafts. Count each application once per category and once in the grand total. Only verified vouchers contribute to collected fees. The multi-post table always requires two matching posts and shows the last four CNIC digits. Only its CSV includes full CNICs. Each download audits report.export with staff ID, report, flags and exported row count excluding headers, with IP redacted.

### Admin dashboard statistics

GET /api/admin/stats returns one aggregate result and applies a 60-second cache. POST /api/admin/stats invalidates it. Both require the staff session and POST checks the origin. Applicant status counts include all registered candidates. Test centres, posts, province and district count submitted applications. Each application counts once per selected post. The same SQL aggregate counts, per post, the applications whose voucher is `unverified` or `verified` as receipts uploaded; pending and rejected vouchers are left out. The post charts, tables and PDF show this as `applications (receipts)` and in a Receipt uploaded column. Registration buckets use APP_TIMEZONE, count candidate account creation and fill gaps in SQL with generate_series. The dashboard splits the post results using the same technical grouping as the application documents list and shows totals for both groups.

GET `/api/admin/stats/pdf` uses the same aggregate and registration range and granularity. It requires a staff session, audits `stats.export`, and downloads an A4 PDF with `Cache-Control: no-store`. The report header and filename use Asia/Karachi time.


Submitted documents retired by the December revision remain in the database and appear under Older documents in the admin modal. The migration removes retired draft documents and queues deletion of their stored objects after commit. The test-centre chart shows the top 15, province totals and a full table sorted by count including zero-count centres.

Run the saved-form conversion with `node --conditions=react-server --import tsx scripts/migrate-form-2026-12-04.ts --dry-run` against the development database. The explicitly enabled `--apply` mode updates compatible centre IDs and stored certificate paths in one transaction, preserves older submitted documents, and queues retired draft assets for deletion after commit. Production apply is disabled.

Migration 0009 backfills account CNICs from saved applications, including drafts. A unique submitted owner takes precedence over duplicate drafts. CNIC stays nullable where legacy accounts cannot be matched. Accounts without a CNIC cannot sign in. Candidate attempt records linked to an account are converted to its CNIC. Historical attempts without a resolvable account are removed.

Migration 0010 adds candidate mobile numbers. Signup requires an 11-digit mobile number beginning with 03. The migration copies valid numbers from existing applications. Accounts without a recorded mobile number can still sign in.
