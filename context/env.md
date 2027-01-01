# Environment variables

`CANDIDATE_REGISTRATION_OPEN` is server-only and defaults to false. Only the exact value `true` enables new candidate accounts. Restart development or rebuild and redeploy after changing it so the homepage and API agree. Use an isolated environment with registration enabled for browser tests that create accounts.

Only `src/lib/env.ts` reads environment variables. Server consumers import `serverEnv` through the guarded server entry point. Client components receive public configuration only. Copy `.env.example` to `.env.local` for local development. Keep credentials in local or deployment secrets and out of source control. Use the Neon `dev` branch for development and a separate `test` branch for tests and test migrations. Keep the pooled and direct connection strings for each branch in the corresponding environment. Configure the private bucket and its browser CORS origins using the [R2 setup guide](../docs/r2-setup.md).

The example's BANK_* values specify the approved Askari Bank receiving account. The branch name is optional and is hidden on vouchers when blank.
Restart the local development server after editing bank settings. The updated details apply at issuance and when displaying a pending voucher issued with the demo IBAN and an all-zero account number. A leftover `DEMO Branch` is treated as blank when the rest of the configured account is real.

Database commands load the local settings. `pnpm db:migrate` uses `DATABASE_URL_UNPOOLED`. `pnpm db:test:migrate` and `pnpm test:db` use `DATABASE_URL_TEST` and check that it differs from the configured dev database. Test cleanup truncates the BASIP tables inside a transaction that rolls back after each case. `pnpm db:seed` hashes the configured admin password and targets `DATABASE_URL`.

Run migration 0014 before using candidate password recovery. If the database ran the earlier recovery prototype, the migration preserves its attempt history in `legacy_password_reset_attempts` and invalidates its unused reset tokens.

During development, set `BASIP_ALLOW_SHARED_TEST_DATABASE=true` in the command's environment to run the test migration or suite on the shared development branch. The test transactions roll back their changes. A migration applies schema changes to the shared branch.

Candidate authentication requires `JWT_SECRET` and `DATABASE_URL`. Admin seed credentials are only required by `pnpm db:seed`. `pnpm test:auth` uses Chrome and the configured development database. It reuses a running local server when available and cleans up only the temporary candidate accounts it creates. Set `BASIP_AUTH_TEST_PORT` to change its default local port (3000).

## Public configuration

The default portal branding is Noble Training and Assessment Services (NTAS). Existing deployments with the original agency name and footer credit configured also display the updated branding.

| Variable | Visibility | Example | Controls |
|---|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Public | `http://localhost:3000` | Portal origin. On Vercel production, an unset or loopback URL falls back to Vercel’s project production domain. |
| `NEXT_PUBLIC_APP_NAME` | Public | `Online Application Form` | Portal title |
| `NEXT_PUBLIC_AGENCY_NAME` | Public | `Noble Training and Assessment Services (NTAS)` | Agency display name |
| `NEXT_PUBLIC_AGENCY_ADDRESS` | Public | `Office 303, 3rd Floor, Sunrise Building, near COMSATS University, Park Road, Islamabad` | Footer address |
| `NEXT_PUBLIC_FOOTER_CREDIT` | Public | `Developed by Noble Training and Assessment Services (NTAS)` | Footer attribution before the agency address |
| `NEXT_PUBLIC_NOTICE_TITLE` | Public | Empty or `SAMPLE v10 — for testing the flow only.` | Optional bold text at the start of the notice |
| `NEXT_PUBLIC_NOTICE_TEXT` | Public | Empty or configured notice copy | Notice bar body. An empty value hides the bar. |
| `NEXT_PUBLIC_CLIENT_ORG_NAME` | Public | `Bureau of Aircraft Safety Investigation Pakistan` | Client organisation name. Set this to the revised value in .env.local and Vercel. The BPS wording comes from site configuration. |
| `NEXT_PUBLIC_CLIENT_ORG_SHORT` | Public | `BASIP` | Client organisation abbreviation |
| `NEXT_PUBLIC_CONTACT_PHONE` | Public | `0305-9889048` | Recruitment helpline |
| `NEXT_PUBLIC_QUERIES_PHONE` | Public | `+92-305-9889048` | Homepage helpline and phone shown in the declaration terms |
| `NEXT_PUBLIC_CONTACT_WEBSITE` | Public | `https://www.ntas.org.pk` | Recruitment website and declaration advertisement link. The former ETTA host also resolves to this default in the portal. |
| `NEXT_PUBLIC_RECRUITMENT_YEAR` | Public | `2026` | Screening year and year cap for experience fields |
| `NEXT_PUBLIC_FEE_PER_POST` | Public | `1500` | Fee in rupees for each selected category. The variable name is retained for deployment compatibility. |
| `NEXT_PUBLIC_CURRENCY_LABEL` | Public | `Rs.` | Currency display prefix |
| `NEXT_PUBLIC_CLOSING_DATE` | Public | `2026-12-31` | Default closing date shown on the homepage and in the terms. It is also the age calculation reference and inclusive cutoff for post-submission centre changes in Asia/Karachi. It is the due date of every new voucher, payable until the end of that day in Asia/Karachi. An empty value uses today for age, leaves centre changes open and blocks submission because no voucher can be issued. |
| `NEXT_PUBLIC_BASIP_ADVERTISEMENT_URL` | Public | `https://basip.gov.pk/page/basip-non-gazetted-advertisement` | Advertisement page on the BASIP website, linked from the homepage in a new tab |
| `NEXT_PUBLIC_ADVERTISEMENT_PATH` | Public | `/downloads/basip-advertisement.pdf` | Advertisement PDF served from the public directory. Update or remove any former JPEG override before deploying. |
| `NEXT_PUBLIC_USER_GUIDE_PATH` | Public | `/downloads/basip-advertisement.pdf` | User guide PDF served from the public directory |
| `NEXT_PUBLIC_AGE_MIN` | Public | `18` | Inclusive age warning minimum |
| `NEXT_PUBLIC_AGE_MAX` | Public | `25` | Inclusive age warning maximum |
| `NEXT_PUBLIC_DOCUMENTS_PDF_MAX_MB` | Public | `10` | Independent limit for the single Supporting Documents PDF, enforced at selection, signing and verification. |
| `NEXT_PUBLIC_MAX_UPLOAD_MB` | Public | `5` | Maximum size of each upload |
| `NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES` | Public | `.jpg,.jpeg,.png,.pdf` | Allowed extensions, narrowed to images for the passport-size photograph |
| `NEXT_PUBLIC_APPLICATION_PREFIX` | Public | `BASIP-2026-` | Application reference display prefix. The database application ID is a UUID. |
| `NEXT_PUBLIC_APPLICATIONS_OPEN` | Public | `true` | Enables the application |
| `NEXT_PUBLIC_ENABLE_STYLEGUIDE` | Public | `true` | Exposes the private development route when enabled. Set false in production. |
| `NEXT_PUBLIC_LOCAL_BACKUP_DEBOUNCE_MS` | Public | `500` | Milliseconds before buffering form changes to local backup |
| `NEXT_PUBLIC_IMAGE_MAX_PX_PHOTO` | Public | `800` | Maximum long edge of a passport photo in pixels |
| `NEXT_PUBLIC_IMAGE_MAX_PX_DOC` | Public | `2000` | Maximum long edge of a document or CNIC image in pixels |
| `NEXT_PUBLIC_IMAGE_QUALITY` | Public | `0.8` | Starting JPEG quality for browser compression |
| `NEXT_PUBLIC_IMAGE_TARGET_KB` | Public | `500` | Target size in KB used to step JPEG quality down |

## Server-only configuration

Set `RESOURCE_MATERIAL_TECHNICAL_URL` and `RESOURCE_MATERIAL_NONTECHNICAL_URL` to the respective HTTPS download folders. Both are optional. The candidate dashboard and voucher render the relevant links only after payment verification. Keep the folder URLs in the server environment.

| Variable | Example | Controls |
|---|---|---|
| `DATABASE_URL` | `postgresql://USER:PASSWORD@POOL_HOST/DB?sslmode=require` | Neon pooled connection for the running application |
| `DATABASE_URL_UNPOOLED` | `postgresql://USER:PASSWORD@DIRECT_HOST/DB?sslmode=require` | Direct Neon connection for migrations |
| `DATABASE_URL_TEST` | `postgresql://USER:PASSWORD@TEST_HOST/DB?sslmode=require` | Connection to the isolated Neon test branch for migrations and integration tests |
| `JWT_SECRET` | Generated secret | HS256 signing secret. Generate at least 32 characters. |
| `JWT_EXPIRES_IN` | `7d` | JWT lifetime and session cookie expiry |
| `AUTH_COOKIE_NAME` | `basip_session` | Session cookie name |
| `BCRYPT_ROUNDS` | `12` | bcrypt password hashing cost |
| `PASSWORD_RESET_TOKEN_TTL_MINUTES` | `10` | Lifetime of the candidate reset token and cookie |
| `PASSWORD_RESET_MAX_PER_CNIC` | `5` | Failed verifications allowed per normalized CNIC within the window |
| `PASSWORD_RESET_MAX_PER_IP` | `20` | Recovery attempts allowed per IP within the window |
| `PASSWORD_RESET_WINDOW_MINUTES` | `60` | Rolling recovery throttle window |
| `PASSWORD_RESET_COOKIE_NAME` | `basip_reset` | HttpOnly candidate recovery cookie scoped to `/api/auth/password` |
| `LOGIN_MAX_ATTEMPTS` | `5` | Failed login limit for an email and IP within the login window |
| `LOGIN_WINDOW_MINUTES` | `15` | Window used to count failed login attempts |
| `R2_ACCOUNT_ID` | Cloudflare account ID | Builds the private S3 endpoint |
| `R2_ACCESS_KEY_ID` | Bucket-scoped R2 access key ID | Required by storage operations |
| `R2_SECRET_ACCESS_KEY` | Bucket-scoped R2 secret | Required by storage operations |
| `R2_BUCKET` | Private bucket name | Holds candidate files |
| `R2_KEY_PREFIX` | `basip` | Base key prefix for candidate files |
| `R2_UPLOAD_URL_TTL_SECONDS` | `300` | Presigned PUT lifetime in seconds |
| `R2_SIGNED_URL_TTL_SECONDS` | `600` | Presigned GET lifetime in seconds |
| `VOUCHER_PREFIX` | `BASIP-VCH-` | Prefix for issued, server-generated voucher numbers |
| `BANK_NAME` | `Askari Bank` | Bank name snapshotted on voucher issuance |
| `BANK_ACCOUNT_TITLE` | `Noble Training & Assessment` | Account title snapshotted on issuance |
| `BANK_ACCOUNT_NUMBER` | `03110200008013` | Account number snapshotted on issuance |
| `BANK_IBAN` | `PK28ASCM0003110200008013` | IBAN snapshotted on issuance |
| `BANK_BRANCH` | `""` | Optional branch name snapshotted on issuance |
| `BANK_BRANCH_CODE` | `0311` | Branch code snapshotted on issuance |
| `ADMIN_SEED_EMAIL` | `admin@example.invalid` | Admin seed account email |
| `ADMIN_SEED_PASSWORD` | Generated strong password | Admin seed password |

`NEXT_PUBLIC_TEST_CENTRE_PROVINCES` filters the required Step 2 select by province. Use `"Punjab,Khyber Pakhtunkhwa,Sindh,Balochistan,Islamabad (ICT)"` for all 25 centres. Balochistan offers Quetta only. `ADMIN_SEED_NAME` supplies the initial staff name. The production seed requires at least 12 characters and rejects the development password.

Set `ADMIN_JWT_SECRET` to at least 32 characters and use a different value from `JWT_SECRET`. The admin cookie is `ADMIN_COOKIE_NAME` (default `basip_admin`) and lasts `ADMIN_JWT_EXPIRES_IN` (default `8h`). Its name must differ from the candidate cookie.

Set `APP_TIMEZONE` to an IANA zone for dashboard registration buckets and the statistics refresh timestamp. The default is `Asia/Karachi`.
