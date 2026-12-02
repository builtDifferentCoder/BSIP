# BASIP application portal

ETTA (Explore Talent Testing & Exam Agency) runs this recruitment portal for the Bureau of Aircraft Safety and Investigation Pakistan (BASIP). Candidates apply for one or more of 18 post types across 34 seats, check eligibility, pay per post and submit. Phase 1 is a Next.js App Router frontend with mock services. Phase 2 connects Neon, JWT authentication and Cloudinary. Phase 3 adds the ETTA review area.

Before any task, read context/00-README.md and the files it points to for that task.

## Hard rules

- Use strict TypeScript. Never use `any`.
- Read configurable values through `src/lib/env.ts`. Never read `process.env` elsewhere. Do not hardcode URLs, fees, dates, contact details or secrets.
- The visual design must match `context/reference/BASIP_Online_Application_Form_SAMPLE_v10.html` exactly. If a later instruction conflicts with the sample's look or layout, the sample wins. Ask before deviating.
- Record the reason for any new dependency in `context/decisions.md` before adding it.
- Write business rules as pure functions with tests.
- Keep `context/reference/BASIP_Online_Application_Form_SAMPLE_v10.html` untouched.

## Commands

- Install dependencies — `pnpm install`
- Start local development — `pnpm dev`
- Check and build — `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`
- Serve the production build — `pnpm start`

When you change behaviour, update the matching context file in the same change.
