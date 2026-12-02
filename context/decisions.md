# Architecture decisions

These decisions are accepted for the indicated phase. Record any new dependency and its rationale here before adding it.

| ADR | Decision | Rationale |
|---|---|---|
| 001 | Next.js App Router with strict TypeScript | Use one app structure for the candidate routes and later route handlers, with typed boundaries. |
| 002 | Tailwind CSS v4 utilities without Preflight | Preserve the approved sample’s native defaults, exact CSS and system fonts. |
| 003 | Native form controls and Zod | Preserve the approved sample markup and validate deployment configuration with a typed schema. |
| 004 | Single-page application at `/apply` | The approved sample is the layout. Keep all seven numbered cards in order and show payment and declaration only when unlocked. |
| 005 | Phase 1 mock services behind interfaces | Exercise the candidate journey before connecting external services. Select the implementation through environment configuration. |
| 006 | Drizzle ORM in Phase 2 | Define and migrate the Neon schema in TypeScript. |
| 007 | jose for JWT in Phase 2 | Use the same token library for signing and verification. |
| 008 | Native `<select>` controls on mobile | Preserve platform keyboard, touch and assistive-technology behaviour. |
| 009 | Next.js, React, React DOM and their TypeScript types | Provide the App Router runtime, rendering and strict type checking. |
| 010 | PostCSS, Tailwind's PostCSS plugin, ESLint and eslint-config-next | Compile Tailwind v4 and check Next.js and TypeScript conventions with the framework's flat config. |
| 011 | Reference markup and behaviour reused in the browser | Render the checked-in form in `/apply` and the gated style guide. Adapt browser behaviour for configured values, control labels, upload limits and eligibility invalidation while preserving the approved HTML. |
| 012 | Vitest | Run focused tests for pure configuration and form rules on Node. |
| 013 | server-only | Mark the server configuration entry point as unavailable to client components. |
