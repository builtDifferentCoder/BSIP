# Environment variables

Only `src/lib/env.ts` reads environment variables. Server consumers import `serverEnv` from the guarded `src/lib/env.server.ts` entry point. Client components consume derived public configuration from `src/config/site.ts`. Keep server-only values out of client bundles and version control. Copy `.env.example` to `.env.local` for local development. Examples for credentials are placeholders. Phase 1 runs with browser mocks and no server credentials. Rows marked Phase 1 remain applicable in later phases where relevant.

| Variable | Visibility | Example | Controls | First phase |
|---|---|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Public | `http://localhost:3000` | Portal origin | 1 |
| `NEXT_PUBLIC_APP_NAME` | Public | `Online Application Form` | Portal title | 1 |
| `NEXT_PUBLIC_AGENCY_NAME` | Public | `Explore Talent Testing & Exam Agency (ETTA)` | Agency display name | 1 |
| `NEXT_PUBLIC_AGENCY_ADDRESS` | Public | `Gulbela Stop, Main Charsadda Road, Peshawar` | Footer address | 1 |
| `NEXT_PUBLIC_FOOTER_CREDIT` | Public | `Developed by ETTA — Explore Talent Testing & Exam Agency (Pvt.) Ltd.` | Footer attribution before the agency address | 1 |
| `NEXT_PUBLIC_NOTICE_TITLE` | Public | Empty or `SAMPLE v10 — for testing the flow only.` | Optional bold text at the start of the notice | 1 |
| `NEXT_PUBLIC_NOTICE_TEXT` | Public | Empty or configured notice copy | Notice bar body. An empty value hides the bar. | 1 |
| `NEXT_PUBLIC_CLIENT_ORG_NAME` | Public | `Bureau of Aircraft Safety and Investigation Pakistan` | Client organisation name | 1 |
| `NEXT_PUBLIC_CLIENT_ORG_SHORT` | Public | `BASIP` | Client organisation abbreviation | 1 |
| `NEXT_PUBLIC_CONTACT_PHONE` | Public | `0302-6425344` | Recruitment helpline | 1 |
| `NEXT_PUBLIC_CONTACT_WEBSITE` | Public | `https://www.ettapk.com` | Recruitment website | 1 |
| `NEXT_PUBLIC_RECRUITMENT_YEAR` | Public | `2026` | Screening year and year cap for experience fields | 1 |
| `NEXT_PUBLIC_FEE_PER_POST` | Public | `1500` | Non-refundable fee in rupees for each selected post | 1 |
| `NEXT_PUBLIC_CURRENCY_LABEL` | Public | `Rs.` | Currency display prefix | 1 |
| `NEXT_PUBLIC_CLOSING_DATE` | Public | empty or `YYYY-MM-DD` | Age calculation reference. An empty value uses today. | 1 |
| `NEXT_PUBLIC_AGE_MIN` | Public | `18` | Inclusive age warning minimum | 1 |
| `NEXT_PUBLIC_AGE_MAX` | Public | `25` | Inclusive age warning maximum | 1 |
| `NEXT_PUBLIC_MAX_UPLOAD_MB` | Public | `5` | Maximum size of each upload | 1 |
| `NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES` | Public | `.jpg,.jpeg,.png,.pdf` | Allowed extensions, narrowed to images for the passport-size photograph | 1 |
| `NEXT_PUBLIC_VOUCHER_PREFIX` | Public | `1BILL-ETTA-` | Voucher number prefix | 1 |
| `NEXT_PUBLIC_APPLICATION_PREFIX` | Public | `BASIP-2026-` | Application number prefix | 1 |
| `NEXT_PUBLIC_PAYMENT_METHODS` | Public | `1bill,jazzcash` | Available methods in display order | 1 |
| `NEXT_PUBLIC_APPLICATIONS_OPEN` | Public | `true` | Enables the single-page application | 1 |
| `NEXT_PUBLIC_USE_MOCK_API` | Public | `true` | Selects browser mocks in Phase 1. Set false when switching to the Phase 2 backend. | 1 |
| `NEXT_PUBLIC_ENABLE_STYLEGUIDE` | Public | `true` | Exposes the private development route when enabled. Set false in production. | 1 |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Public | `etta-recruitment` | Cloudinary cloud name used by the upload client | 2 |
| `DATABASE_URL` | Server only | `postgresql://USER:PASSWORD@POOL_HOST/DB?sslmode=require` | Neon pooled application connection | 2 |
| `DATABASE_URL_UNPOOLED` | Server only | `postgresql://USER:PASSWORD@DIRECT_HOST/DB?sslmode=require` | Direct Neon migration connection | 2 |
| `JWT_SECRET` | Server only | Generate a random secret of at least 32 characters | JWT signing secret | 2 |
| `JWT_EXPIRES_IN` | Server only | `7d` | JWT lifetime. The Phase 1 mock uses a public default with the same duration. | 2 |
| `AUTH_COOKIE_NAME` | Server only | `basip_session` | Session cookie name | 2 |
| `BCRYPT_ROUNDS` | Server only | `12` | Password hashing cost | 2 |
| `CLOUDINARY_API_KEY` | Server only | `YOUR_CLOUDINARY_API_KEY` | Cloudinary API key for signed uploads | 2 |
| `CLOUDINARY_API_SECRET` | Server only | `YOUR_CLOUDINARY_API_SECRET` | Server-side upload signing secret | 2 |
| `CLOUDINARY_UPLOAD_FOLDER` | Server only | `basip/applications` | Base folder for private document uploads | 2 |
| `ADMIN_SEED_EMAIL` | Server only | `admin@example.invalid` | Email for the admin seed account | 2 |
| `ADMIN_SEED_PASSWORD` | Server only | Generate a strong unique password | Initial admin seed password | 2 |
