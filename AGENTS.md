# BASIP application portal

Nobel Training and Assessment Services (NTAS) runs this recruitment portal for the Bureau of Aircraft Safety and Investigation Pakistan (BASIP). The roles are `user` and `admin`. Phase 1 is the full user portal with Next.js App Router, Neon and Drizzle, JWT, Cloudinary, voucher issuance and receipt upload. Phase 2 adds NTAS's admin workflows.

Before any task, read context/00-README.md and the files it points to for that task.

## Hard rules

- Use strict TypeScript. Never use `any`.
- Shared Zod schemas validate data in the browser and on the server.
- Never trust the client for fees, eligibility, status or ownership.
- Read configurable values through `src/lib/env.ts`. Never read `process.env` elsewhere. Do not hardcode URLs, fees, dates, contact details or secrets.
- The visual design must match `context/reference/BASIP_Online_Application_Form_SAMPLE_v10.html` exactly. Where [context/form-spec.md's change log](context/form-spec.md#client-change-log--2026-12-04) differs from the reference HTML, the change log wins. Ask before other visual deviations. The approved [brand palette](context/design.md#brand-colours) supersedes the reference colours.
  - Approved exceptions: the Save buttons, the saved/offline status line, the read-only state of locked fields after submission, the voucher and receipt pages, and the auth pages. These still use only the sample's styles.
  - The [form specification](context/form-spec.md) records approved form-field and flow changes, including Test Centers and the Technical Qualification fields.
- Record the reason for any new dependency in `context/decisions.md` before adding it.
- Write business rules as pure functions with tests.
- Keep `context/reference/BASIP_Online_Application_Form_SAMPLE_v10.html` untouched.

## Commands

- Install dependencies — `pnpm install`
- Start local development — `pnpm dev`
- Check and build — `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`
- Check shared domain coverage — `pnpm test --coverage`
- Check candidate authentication in Chrome — `pnpm test:auth` against the migrated development database
- Check draft recovery and submission in Chrome — `pnpm test:apply` against the migrated development database
- Check voucher downloads and receipt submission in Chrome — `pnpm test:voucher` against the migrated development database
- Generate migrations — `pnpm db:generate`
- Migrate the development branch — `pnpm db:migrate`
- Migrate and test the separate test branch — `pnpm db:test:migrate`, `pnpm test:db`
- Open Drizzle Studio — `pnpm db:studio`
- Seed the configured admin — `pnpm db:seed`
- Serve the production build — `pnpm start`

When you change behaviour, update the matching context file in the same change.
