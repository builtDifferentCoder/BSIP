# Project context

| File | What it contains |
|---|---|
| [project.md](project.md) | Organisations, roles, candidate journey, phases and glossary |
| [form-spec.md](form-spec.md) | Field order, visibility, validation, post catalogue and appendices |
| [eligibility-rules.md](eligibility-rules.md) | Evaluation order, exact messages and downstream state |
| [design.md](design.md) | Visual system, component behaviour, accessibility and copy |
| [backend.md](backend.md) | Server contract, schema, API routes, field locks, uploads, vouchers and receipts |
| [env.md](env.md) | Public and server-only configuration, with examples and phase requirements |
| [open-questions.md](open-questions.md) | Conflicts in the sample and temporary implementation defaults |
| [decisions.md](decisions.md) | Accepted architectural decisions and their rationale |
| [Admin review](review-admin.md) | Staff workflow, security, query performance and accessibility verification |
| [Reference sample](reference/BASIP_Online_Application_Form_SAMPLE_v10.html) | Client-approved v10 form, with markup, lookup data and behaviour |

| Task | Read next |
|---|---|
| UI or application layout | Design, form spec, relevant eligibility rules and open questions |
| Form logic or tests | Form spec, eligibility rules, open questions and the reference sample |
| Backend or database | Backend, env, form spec, eligibility rules and decisions |
| Authentication | Project, backend, design (Auth pages), env and decisions |
| Configuration | Env, decisions and the context file for the affected behaviour |
| Deployment | Project, backend, env and decisions |

Use the reference sample for layout and recruitment behaviour, the form spec for approved changes, and the backend spec for server contracts. Apply the defaults documented in open questions where needed. Update the corresponding context when behaviour changes.
