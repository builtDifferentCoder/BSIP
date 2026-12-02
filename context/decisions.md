# Architecture decisions

These decisions are accepted for the indicated phase. Record any new dependency and its rationale here before adding it.

| ADR | Decision | Rationale |
|---|---|---|
| 001 | Next.js App Router with strict TypeScript | Use one app structure for the candidate routes and later route handlers, with typed boundaries. |
| 002 | Tailwind CSS v4, project tokens, no UI kit | Implement the ETTA design system with purpose-built, accessible components. |
| 003 | react-hook-form and Zod | Maintain wizard form state across steps and share validation schemas with the domain layer. |
| 004 | Seven-step wizard | Keep each step manageable for mobile users and support draft saving between visits. |
| 005 | Phase 1 mock services behind interfaces | Exercise the candidate journey before connecting external services. Select the implementation through environment configuration. |
| 006 | Drizzle ORM in Phase 2 | Define and migrate the Neon schema in TypeScript. |
| 007 | jose for JWT in Phase 2 | Use the same token library for signing and verification. |
| 008 | Native `<select>` controls on mobile | Preserve platform keyboard, touch and assistive-technology behaviour. |
