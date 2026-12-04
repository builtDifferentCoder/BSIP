# BASIP application portal

Nobel Training and Assessment Services (NTAS) operates the candidate and staff portals for BASIP. Candidates start at `/apply`. Staff sign in at `/admin/login`.

## Local development

Copy `.env.example` to `.env.local` and configure the development database, Cloudinary and authentication settings. Keep the test database on a separate Neon branch. See [environment settings](context/env.md) and [deployment](docs/deploy.md).

1. Run `pnpm install` and `pnpm db:migrate`.
2. Set the admin seed settings and run `pnpm db:seed`.
3. Run `pnpm dev`.

Set `ADMIN_JWT_SECRET` to a secret of at least 32 characters that differs from `JWT_SECRET`. Configure `ADMIN_JWT_EXPIRES_IN` (default `8h`), `ADMIN_COOKIE_NAME` (default `basip_admin`), `APP_TIMEZONE` (default `Asia/Karachi`), and `NEXT_PUBLIC_TEST_CENTRES`. Set `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD` and `ADMIN_SEED_NAME` for the first staff account. Change the default admin password before go-live.

## Verification

- `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` check the project.
- `pnpm db:test:migrate` and `pnpm test:db` exercise the isolated Neon test branch.
- `pnpm test:admin` runs Chrome checks for staff access, the dashboard and accessibility. Use a disposable app database with a seeded staff account and synthetic candidates. The optional workflow checks use `BASIP_ADMIN_E2E_ISOLATED=true` and exercise the `Ready Candidate` and `Underpaid Candidate` unverified receipt fixtures. These checks approve one receipt, reject the other, and change the seeded password.
- `pnpm test:admin:load` creates 20,000 synthetic applicants in an in-memory PostgreSQL database and reports query execution times.

See the [project context](context/00-README.md) and [admin review](context/review-admin.md).
