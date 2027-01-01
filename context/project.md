# BASIP recruitment portal

The Bureau of Aircraft Safety Investigation Pakistan (BASIP) is recruiting for 18 post types and 34 seats, spanning BPS-15 or below. Noble Training and Assessment Services (NTAS) runs the screening process. The portal collects applications and evidence, checks eligibility, issues vouchers and records receipts.

| Role | Permissions |
|---|---|
| `user` | Registered candidates sign in with CNIC and password, save and resume an application, submit, edit permitted fields and upload the payment receipt. New registration is closed by default. |
| `admin` | NTAS staff sign in with email and password at `/admin/login`. The seed creates the first admin. A signed-in admin can add another admin. |

## Admin flow

Sign in → review or download dashboard statistics → filter applicants → inspect the receipt from the Unverified table → approve payment or reject it with a reason. Staff can mark a payment verified from the Rejected tab after further review. The candidate dashboard and voucher show the rejection reason while the payment is rejected and the normal verified state after approval.

## Candidate flow

When registration is closed, the homepage and login card explain that registered candidates retain access. The login card omits the account creation link. Old signup links lead to login with any safe destination preserved. Existing sessions, password recovery, application records, vouchers and admin access remain available under their usual rules.

Log in (or sign up when open) → `/apply` → complete four application pages with Save & Continue and automatic local backup → Review → Check My Eligibility → Declaration & Submit → voucher issued → voucher preview → Download PDF → pay outside the website → upload the transaction receipt → voucher becomes `unverified`. An admin can mark it `verified` or `rejected`.

The form uses the CNIC from the account. The dashboard masks the middle seven digits. Each user can have one application, which can cover several posts. Authentication is required to see the form, including any style-guide preview that renders it, and to save or submit. Drafts are editable in full. After submission, fields listed in [the backend lock contract](backend.md#d-fields-locked-after-submission) are read-only. Other fields can still be updated if the application remains valid and eligible.

The home page's “Click Here” link for the application form opens `/login`. Signed-in candidates go to `/dashboard`. A logged-out visit to `/apply`, `/dashboard` or `/voucher` goes to `/login?next=…`, using the requested page as the destination. The login and sign-up pages keep the destination when linking to each other. After successful authentication, use a validated same-site `next` path or fall back to `/dashboard`.

Candidates can open Forgot password from the login page. They enter their CNIC and registered mobile, choose a new password, then return to login. The reset ends their previous candidate sessions and preserves their saved work. Candidates without a recorded mobile can call the queries number for help. Staff have no self-service reset.

## Logout and expiry

Put “Log out” at the top right of every signed-in page. If unsaved changes exist, ask the user to save and log out, log out without saving, or cancel. A failed save keeps the user signed in and their backup intact. Explicit logout clears the session, all app localStorage keys, IndexedDB files, cached session info and in-memory data on the device. Notify every open tab so they clear the data and return to login as well.

Session expiry preserves the local backup and pending files. Restore them after the same user signs in again.

## Phases

1. **Phase 1.** Full user-facing portal with Next.js App Router and TypeScript, Neon Postgres with Drizzle, JWT sessions, a private R2 bucket, and Vercel deployment.
2. **Phase 2.** NTAS admin features, including reviewing applications, verifying receipts, filtering by post and exporting records.

## Glossary

| Term | Meaning |
|---|---|
| BPS | Basic Pay Scale, the grade of a post |
| CNIC | Computerized National Identity Card |
| Domicile | Official certification of domicile used for quota eligibility |
| Tehsil | An administrative subdivision of a district |
| PCAA | Pakistan Civil Aviation Authority |
| B1 / B2 licence | Aircraft maintenance licensing categories. B1 covers mechanical maintenance and B2 covers avionics. |
| ATC | Air traffic control |
| LTV / HTV | Light transport vehicle / heavy transport vehicle |
| HEC | Higher Education Commission |
