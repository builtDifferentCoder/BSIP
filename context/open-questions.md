# Open questions

| Question for NTAS/BASIP | Current sample behaviour | Implementation default until confirmed |
|---|---|---|
| Client to confirm whether an ATC option is needed | The sample offers ATC where applicable. | Any option except None satisfies an ATC post. |
| Is a separate application required per post? | Term 7 says to use a separate application for each post. The fee paragraph says one application covers all selected posts. | Support one application covering all ticked posts. Keep both terms verbatim. |
| Are domicile certificate and CNIC attachments required? | Term 1 asks applicants to attach them. The 4 December revision removed both upload fields. | Keep the submitted wording and the approved form fields. |
| Which education options qualify for Assistant (BPS-15)? | The advertised requirement is a 2nd-class Bachelor's. Both Intermediate options pass the option-membership check. | Preserve the options and check. Flag the mismatch for an explicit catalogue change. |
| Must Staff Car Driver hold both LTV and HTV? | Term 9 says both. Any of LTV, HTV or both passes if both sides are attached. | Preserve the three valid choices and require both sides. |
| What are the closing date and age range per post? | Closing date is unset, so age uses today. The sample warns outside 18–25 for every post. | Use the configured closing date or today, and an inclusive configurable 18–25 default. Keep this advisory. |
| Which experience thresholds govern technical, medical and HF posts? | The catalogue gives years and alternatives. The check requires a named technical organisation and its certificate, and only a positive simple experience total for medical/HF. | Preserve these checks. Do not enforce the advertised year thresholds or invent a way to classify the medical/HF alternative. |
| What evidence must a technical candidate provide after selecting None? | None causes a warning and bypasses training and PCAA checks. Technical organisation checks still run. | Preserve this branch and the examination rejection message. |
| How should the first qualification row show a specified qualification? | `syncQualLevelLabel()` calls `v()`, which is scoped inside `checkEligibility()`. Selecting Others throws. | Read the current value in scope and show it as text; use “Others — specify” when it is blank. |
| Does one relevant qualification have to satisfy every selected post? | It checks the single value against every selected post. A specified Others value bypasses option matching, even when a particular selected post does not offer it. | Keep the shared choice and sample bypass until separate per-post evidence is defined. |
| When should course and software certificate controls appear? | The sample displays course details and office certificate controls continuously. Only ticked courses and Trained rows are checked. | Keep the fields visible in the approved sample layout. Require course evidence when ticked. Office evidence is optional. |
| How much draft data should a selection change clear? | Qualification options, technical radios and the office table rebuild. Other hidden values and agreement can survive. Edits outside Step 2 may leave payment visible after a failed recheck. | Use the sample’s selection changes and visibility. Invalidate eligibility and agreement after edits to Cards 1–5 before submission. Preserve submitted data through the field locks. |
| Should additional quotas ask for more fields or evidence? | Terms mention citizenship, minority and disability quotas, and a disability certificate. The form has no dedicated controls for them. | Preserve the available fields. Ask for the additional fields and verification steps before adding quota-specific logic. |

## Voucher and submitted application defaults

| Question | Default |
|---|---|
| What does `pending` mean? | Treat the voucher as unpaid until the user submits a receipt. |
| Can the user replace an `unverified` receipt? | Keep the submitted receipt immutable. A replacement workflow after rejection still needs a client decision. |
| How much must the receipt show? | The paid amount must be at least the voucher amount. |
| Are the post-submission locks complete? | Use the [locked-field list](backend.md#d-fields-locked-after-submission) until the client confirms any changes. The whole revised technical licence evidence block is locked. |
| Does the voucher expire after `VOUCHER_VALID_DAYS`? | Display the due date. Accept receipts after it when all receipt checks pass. |

| Which test centres should be offered? | Use district headquarters for configured provinces. Confirm headquarters and labels with NTAS. |
| Which fields determine region? | Group by postal province and district. Domicile is free text. |

## December 2026 address and centre assumptions

- Tehsil, city, province and district describe the permanent address. The temporary address is a single free-text field.
- Confirm city lists with client.
- Confirm the headquarters labels for the seven Karachi metropolitan districts, Jamshoro (the Sindh project report names Jamshoro and several district offices are in Kotri), and whether to label Taunsa as Taunsa Sharif.
- The old unqualified Karachi centre label does not identify one of seven districts. Keep it on submitted records and ask affected draft applicants to select a centre.

## Development accounts awaiting a CNIC

Migration 0009 assigned CNICs to three of six candidate accounts. The following accounts still need NTAS to verify a unique, valid CNIC before login can be enabled.

| Account ID | Saved application |
|---|---|
| `7da3de50-816e-4178-96dd-9ed584e2542e` | No application |
| `9184c7e9-2be5-4a91-9bb5-c19a5daaefb8` | Draft |
| `c9abfbc8-5e96-4911-ba93-13b98e7f15fe` | Draft |

Migration 0010 copied a valid mobile number to five of the six development accounts. A missing legacy mobile number does not block login.

## 8 December client questions

- Did “NDC (ex-FATA)” mean “NMD (Newly Merged Districts, ex-FATA)”?
- Should the quota list include AJK or ICT?
- Does term 7's separate application requirement take precedence over the fee section's single application?
