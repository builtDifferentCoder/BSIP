# Design system — "Official, calm, exact"

## Intent
Candidates are mostly on mid-range Android phones, often on slow mobile data, filling a high-stakes government form. The interface must feel like a well-run public service: plain, trustworthy, precise. Our discipline reference is the GOV.UK Design System (clarity, one thing per page, error summaries), dressed in ETTA's navy and gold. It must NOT look like a SaaS landing page or a generic AI-generated dashboard.

## Colour tokens (define as CSS variables + Tailwind theme)
- --navy-900 #152A55 (hover/pressed)
- --navy-700 #1F3B73 (brand primary: header, primary buttons, headings)
- --navy-50  #EEF2F9 (selected rows, info panels)
- --gold-500 #D4AF37 (accent ONLY: focus ring, active step marker, 2px section rule. Never gold text on white, which fails contrast.)
- --paper    #F7F5EF (page background, warm off-white)
- --surface  #FFFFFF (cards, inputs)
- --line     #D9D4C7 (borders, dividers)
- --ink      #1A1D24 (body text)
- --ink-muted #5B6170 (hints, secondary text)
- --success #2E7D32 / bg #E6F4EA
- --danger  #B3261E / bg #FDECEA
- --warning #8A6100 / bg #FFF4D6
Every text/background pair must pass WCAG AA.

## Typography (next/font, self-hosted, subset latin)
- Headings: Source Serif 4, weight 600. A serif gives an official, document-like voice.
- Body and UI: IBM Plex Sans, 400/500/600.
- Numbers that people copy or check (CNIC, voucher no., application no., fees, marks): IBM Plex Mono, tabular-nums.
- Scale (px): 13 / 14 / 16 / 18 / 22 / 28 / 36. Body 16. Inputs are ALWAYS 16px, so iOS does not zoom. Line-height 1.5 for body, 1.25 for headings.

## Shape and depth
- Radius: 4px inputs and buttons, 6px panels. No pills, no rounded-2xl.
- No drop shadows. Separate surfaces with 1px --line borders.
- Section header = step number in a small navy square + serif title + 2px gold rule underneath (this echoes the client's sample).

## Layout
- Form column max-width 720px. Spacing on a 4px grid: 8 / 12 / 16 / 24 / 32 / 48.
- Desktop (≥1024px): sticky left step rail listing steps 1–7. Completed steps show a check, the current one a gold marker, locked ones are muted.
- Mobile: a compact top bar, "Step 3 of 7 · Post-specific requirements", with a thin progress line. Primary actions are full-width and sit at the bottom of the step.
- Tables (qualifications, experience, organisations) turn into stacked labelled cards below 640px. No horizontal scrolling on phones.

## Components (build our own in src/components/ui — no shadcn or other kit)
Button (primary navy / secondary outline / quiet text / danger), TextField, Select (native), RadioGroup and CheckboxGroup (fieldset + legend), Checkbox, DateField, FileField, Table/RowCards, Panel, Notice (info/success/warning/danger), ErrorSummary, StepRail, StepHeader, Money (formats "Rs. 1,500"), Mono.
- Labels sit above fields. Hints go between label and input. Errors go below, in danger colour, with an icon and text (never colour alone).
- Required fields: asterisk plus visually hidden "required". Optional fields say "(optional)".
- On a failed "Continue", an ErrorSummary at the top of the step lists every error as a link that focuses the field.
- FileField: a bordered row showing the file name, size, type, an image thumbnail, and Replace/Remove. It enforces the size limit from env and the accepted types. No drag-and-drop-only UI.
- "Add another row" is a quiet text button with a plus icon, placed under its table.

## Icons
lucide-react, 16–18px, stroke 1.75. Only where they help meaning (check, alert, upload, plus, trash). Never decorative.

## Motion
Colour/border transitions of 120–150ms only. No page animations, no skeleton shimmer, no confetti. Respect prefers-reduced-motion.

## Voice and copy
Plain English, second person, short sentences. Say what to do, not what went wrong ("Enter your CNIC as 13 digits without dashes"). No exclamation marks, emoji, "Oops", "Welcome back!" or marketing language. Keep the client's terminology: CNIC, domicile, tehsil, BPS, 1Bill.

## Forbidden (this is what makes UIs look AI-generated)
Gradients; glassmorphism; purple/indigo/teal accents; hero sections, blobs and illustrations; emoji; centred marketing copy; card grids of features; oversized rounded corners; heavy shadows; dark mode toggle; testimonial/stat counters; placeholder lorem ipsum; icons on every label.

## Accessibility
WCAG 2.2 AA. A visible focus ring on everything: 2px gold outline with a 2px navy offset. Full keyboard flow. Radio/checkbox groups use fieldset/legend. Errors are linked with aria-describedby. Announce step changes to screen readers. Tap targets at least 44px.

## Auth pages
Desktop: a two-column split. Left: a navy panel with the recruitment facts (organisation, number of posts and seats, closing date, helpline, website — all from env/config) in white and gold. No imagery. Right: the form on paper. Mobile: a navy header band with the facts collapsed into one line, then the form.
