# BASIP recruitment portal

The Bureau of Aircraft Safety and Investigation Pakistan (BASIP) is recruiting for 18 post types and 34 seats, spanning BPS-15 to BPS-04. Explore Talent Testing & Exam Agency (ETTA) runs the screening process. The portal guides candidates through the required evidence, eligibility, per-post fees and submission.

| Role | Permissions |
|---|---|
| Client | Create an account, sign in, manage their own draft, apply for one or more posts, attach documents, check eligibility, record payment, submit and view their own applications. |
| Admin | ETTA staff review applications, filter by post, view fee status and export application data in Phase 3. |

The candidate signs up or logs in → opens the dashboard → starts the single-page application → checks eligibility → records payment → accepts the declaration → submits → views the application number and submitted application from the dashboard.

## Phases

1. **Phase 1, current.** Frontend only on Next.js App Router with TypeScript. The approved sample’s seven cards render on one page at `/apply`. Client-side mock services sit behind interfaces and are selected by environment configuration. Admin functionality is deferred. The Phase 1 auth prompt calls for a guarded placeholder page.
2. **Phase 2.** Neon Postgres with Drizzle, email and password auth with signed JWTs in an httpOnly cookie, signed Cloudinary uploads and server-side persistence and eligibility. Vercel hosts the app.
3. **Phase 3.** ETTA review area with filtering by post, CSV/Excel export and fee status.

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
| 1Bill | The voucher payment channel named in the sample |
| JazzCash | The alternative payment method named in the sample |
| HEC | Higher Education Commission |
