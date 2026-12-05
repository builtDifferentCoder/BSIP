# Eligibility rules

Match the source evaluation order and item wording. Use the configured ages, reference date, fee and currency where the sample interpolates recruitment values. Read [open questions](open-questions.md) for adopted defaults. A message belongs to INCOMPLETE, FAIL, or WARN. Evaluate all applicable items in order, then use the first populated outcome in that precedence. With no outcome items, the candidate is eligible.

## Evaluation order

1. No selected posts → INCOMPLETE immediately. Heading: “Select at least one post first”. Copy: “Tick one or more posts in Step 2 — the requirements and the check depend on them.”
2. Require at least one valid B1 or B2 stream per selected B1/B2 post. A missing selection is INCOMPLETE “Select B1, B2 or both for {post}”. Trim text and evaluate personal fields in this order:
   - Missing full name → INCOMPLETE “Full name”.
   - Missing father/husband name → INCOMPLETE “Father / husband name”.
   - Missing date of birth → INCOMPLETE “Date of birth”.
   - Missing email → INCOMPLETE “Email”. An invalid email fails the shared sign-up validator.
   - Missing mobile → INCOMPLETE “Mobile number”. Otherwise, if it fails `^03\d{9}$` → FAIL “Mobile number must be 11 digits starting with 03.”
   - Missing permanent address, tehsil, city, district or temporary address → one INCOMPLETE item per field, respectively “House no. (postal address)”, “Tehsil / suburb”, “City”, “District”.
   - City Other without specified text → INCOMPLETE “Please specify your city”.
   - District Other without specified text → INCOMPLETE “Please specify your district (Step 1 — Other)”.
   - Missing domicile, province or gender → one INCOMPLETE item per field, respectively “Domicile”, “Province”, “Gender”.
3. Calculate full-year age from Step 1. If valid and outside the inclusive configured range → WARN “Your age is outside the advertised 18–25 years (yours: {X years, Y months, Z days} as of {today or closing date (YYYY-MM-DD)}). Age relaxation is as per Government rules — this does not block your application; the department will decide on relaxation.”
4. Missing relevant qualification → INCOMPLETE “Qualification relevant to the selected posts (Step 3)”. Otherwise, Others without text → INCOMPLETE “Please specify your qualification (Step 3 — Others)”. For a choice besides Others, loop through selected posts in catalogue order. Each post without the choice in its options → FAIL “Your qualification does not match the required qualification for {label} ({eduText}).”
5. If any technical post is selected, check the technical qualification:
   - Missing choice → INCOMPLETE “Technical qualification (Step 3)”. Equivalent/Military and Others also require their speciality. All choices except None require a technical qualification certificate.
   - B1 posts accept B1. B2 posts accept B2. The two B1/B2 posts each accept a qualification matching any stream selected for that post. ATC accepts any available choice except None. Equivalent/Military and Others satisfy every category.
   - None → WARN “You selected 'None' for technical qualification — your application will be accepted, but you will be automatically rejected for the examination test (as per the specification).”
   - The mismatch names the required category or selected streams. A mismatch → FAIL “The post {label} requires a {licCat} licence (yours: {value}).”
   - PCAA holder with missing number → INCOMPLETE “PCAA licence number (Step 3)”.
   - PCAA holder with validity unchecked → FAIL “Your B1 / B2 / ATC licence must be valid and PCAA-certified.” If checked, missing attachments → INCOMPLETE “Licence photograph (Step 3)” then “Valid-upto photograph (Step 3)”.
6. For any technical post, check experience and courses:
   - Each named organisation without a certificate → INCOMPLETE “Experience certificate for {organisation} (Step 3 — letterhead, signed by Head of HR)”.
   - No named organisation → INCOMPLETE “Technical experience — add at least one organisation (Step 3)”. The sample deliberately applies no technical year threshold.
   - Each investigation experience block with years above zero and no certificate → INCOMPLETE “Experience certificate for an investigation experience entry (Step 3)”.
   - ATC sector or institute supplied without a certificate → INCOMPLETE “ATC qualification certificate (Step 3)”.
   - For each ticked course in display order, unfilled Other detail → INCOMPLETE “Please specify the 'Other' investigation course (Step 3)”. Missing certificate → INCOMPLETE “Qualification certificate for the course: {course label} (Step 3)”.
7. Require obtained and total marks or CGPA in the first academic row and extra rows with a qualification. Total must be positive and obtained must not exceed total.
8. For medical or HF selections, rounded positive simple experience total must exceed zero. Otherwise → INCOMPLETE “Experience details — add at least one job in the experience table (Step 3)”. Missing Step 4 experience certificate → INCOMPLETE “Experience certificate (Step 4)”. The sample applies no further threshold.
9. For a driver selection, check type, front and back in order. Missing entries → INCOMPLETE “Driving licence type — LTV / HTV / Both (Step 3)”, “Driving licence — front side (Step 3)”, “Driving licence — back side (Step 3)”.
10. Require “Photograph (Step 1)”.
11. Require “Preferred test centre (Step 2)” from the configured province-filtered list.

## Outcome and declaration state

- **INCOMPLETE**, except the no-post branch above. Heading “Form incomplete”. Intro “Please complete these before the eligibility check:” followed by the incomplete items only. Link each item to its input.
- **FAIL**, if no incomplete items exist. Heading “You are not eligible for the selected post(s)”. Intro “Against the advertisement:” followed by the failure reasons only. Closing copy “Untick the post(s) you do not meet in Step 2, or apply for a different post if you meet its criteria.”
- **WARN**, if no incomplete or fail items exist. Heading “Eligible with a warning — read before submitting”. Show warning items and indicate that the candidate may proceed to declaration and submission for the stated posts and total fee.
- **Eligible**, with no items. Heading “You are eligible — proceed to declaration”. Show the selected posts and total fee, and explain that the voucher will be issued after submission.

Both eligible outcomes reveal Declaration & Submit. Before submission, changes to Cards 1–5 clear eligibility and declaration. The server repeats full validation and eligibility on submit and after submitted edits, with allowances for archived legacy evidence. Check Eligibility issues no voucher. The server creates the voucher in the transaction that submits the application. See [form flow](form-spec.md#flow-changes-approved-by-the-client) and [backend](backend.md#c-voucher-lifecycle).
