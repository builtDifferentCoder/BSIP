# Application form specification

The application has five or six pages under /apply/[step], depending on the posts selected. Read [Eligibility rules](eligibility-rules.md) for gating and [Open questions](open-questions.md) for implementation defaults. Use the approved reference for the form layout and copy where this specification gives no revisions.

## Client change log

### Client change log — 2026-12-10

- Open and download the advertisement as a PDF from the home page. The User Guide keeps its existing PDF link.

### Client change log — 2026-12-09

- Add an Advertisement row above User Guide on the homepage, with links to view and download the supplied advertisement.
- Between Advertisement and User Guide, link to the advertisement on the BASIP website, then list the newspaper advertisements and corrigendum from `src/config/newspapers.ts` with View and Download buttons. The corrigendum has a NEW badge and the extended last date.
- Add AJK to the quota list and use NMD (ex-FATA). Recover the former NDC spelling for drafts and preserve the original value on submitted applications.
- Explain the document PDF size limit and recommend scanning in black and white at 150 dpi. Oversize errors show the selected file size and the configured limit.

- Use “Licence Holder (if done*) - Licence Photograph with validity page photograph” for item 16 of the upload checklist.
- Default the closing date to December 31, 2026. The homepage shows “Dec 31, 2026”. The terms, age calculation and test-centre change cutoff use the configured date.
- Show the resource material on the dashboard and voucher after payment verification. Choose the technical and non-technical folders using the Step 2 post groups and the posts on the issued voucher.
- Use a green and gold career-opportunities homepage with BASIP and NTAS branding, a linked queries helpline, the supplied advertisement PDF, and a link to the candidate login. Keep the mandatory-fields and age-relaxation notices below the application table.

- Add Quetta as the only Balochistan test centre. Place Balochistan after Sindh and before Islamabad in the 25-centre catalogue.
- Configure the approved Askari Bank account in the environment example. Skip empty bank rows in voucher previews, PDFs and admin tiles. Show the configured payment account on pending vouchers issued with the demo IBAN and an all-zero account number. Existing vouchers retain their issued snapshots. Display the NTAS logo in the voucher preview and PDF.
- Use “Organization / Institute” in Technical Qualification and display the corrected B2 and ATC military speciality labels. Keep the stored codes B1, B2 and ATS.
- Add None as the last qualification. It clears all other selections and has no institute. It satisfies the qualification selection requirement and produces one examination warning instead of a category mismatch.
- Use “Licence”, “I am a licence holder” and “My licence is valid & certified”. Label the number field “Licence number”, with “e.g. B1-12345” as the example. Retain the existing validation rules.

### Client change log — 2026-12-08

- Require Religion, Disability and Quota. Lock these answers after submission. Use the approved quota choices in `data/quotas.ts`.
- Show the Technical Qualification checkboxes for every candidate. Require an institute for each selected qualification and the relevant speciality for Equivalent/Others and Military. Check each selected post against its category and selected streams. Lock qualification rows after submission.
- Keep PCAA holder, number and validity. Remove its photo uploads and every other upload from Post-Specific Requirements.
- Start technical experience with one organisation and one aircraft row. Allow ten organisations and removable additional organisations and aircraft rows.
- Insert the Aircraft Investigation Qualification & Experience page after Post-Specific Requirements for selections that show technical experience. Keep the `investigationExperience` data path and calculate the step numbers from the visible pages.
- Replace Supporting Documents with Mandatory / Additional documents to be uploaded. Show the technical list when any post is in the technical group of Step 2. Require one editable `documents.bundle` PDF using the independent size limit.
- Charge once per fee category, including both ATS posts in one category and each selected B1/B2 stream in its category. Existing vouchers keep their issued amounts.
- Use the updated declaration, notes and advertisement sections. Test centre changes close after the configured closing date in Asia/Karachi. Recover draft data and retire obsolete uploads on the next save. Show old submitted uploads under Older documents in admin.

### Client change log — 2026-12-06

- Use the shared green header with the BASIP logo on the left and the Government of Pakistan emblem on the right. On the home screening card, align the mandatory-field and age-relaxation notices beside the recruitment details on desktop and stack them below the details on phones. Match the notice text and borders to the recruitment details text colour. The three actions span the card beneath both columns. Repeat the mandatory-field notice under application progress.
- Prefill editable mobile and email from the account when loading the application or a local backup. Both are required and email uses sign-up validation. Save and submit also fill blank contacts from the account. Form edits do not change account details.
- Use file rows with the name, size and View action. Editable uploads offer Choose file, Replace for single files, Delete, and Add another certificate for multiple files. Preserve local additions and deletions across reloads and remove obsolete saved assets after a successful write. Receipt upload uses the same control. Locked rows retain View.
- Remove the “Licence” label from all post rows. Display the fixed B1, B2 or ATC category by itself where applicable. When either B1/B2 post is selected, require one or both of B1 and B2 in `postLicenceStreams`. Clear its streams on deselection and lock them at submission. Show streams in Review, voucher PDFs and staff views. The stats table counts each chosen stream and the chart counts applications per post.
- Offer B1, B2, Equivalent/Military, Others and None as technical qualifications. Check the chosen qualification against each selected post's category or selected streams. Clear historical B1/B2 qualifications in drafts and display submitted values as stored.
- Use the client's 17 terms, fee paragraph and three numbered notes in the scrollable declaration box. See [Open questions](open-questions.md) for the wording to confirm.

### 2026-12-05

- 2026-12-05: technical qualification restored to the sample layout with options B1, B2, B1/B2, Equivalent/Military, Others, None; per-licence blocks removed.

- Derive Technical Qualification training blocks from the selected posts. Remove category selection, speciality and the None warning. Keep the training evidence locked on submission and retain historical values.
- Use “Bureau of Aircraft Safety Investigation Pakistan” as the client name. Use “BPS-15 or below” for the recruitment range and both post group headings. Individual grades stay as advertised.

### 2026-12-04

### 2026-12-04: CNIC login

- Signup collects full name, CNIC number, mobile number, email, password and password confirmation, in that order. Candidates log in with CNIC and password. Admins continue to log in with email and password.
- Show the account CNIC in Personal Information with “From your account”. Keep it read-only at every stage and show it with dashes in Review and on the voucher.
- Save, submit and update use the account CNIC for the form data and extracted application column.

- Personal Information keeps the required locked passport-size photograph and removes the CNIC front, CNIC back and domicile scan uploads. The CNIC number and Domicile fields remain.
- Postal address collects permanent address, tehsil, province, province-filtered city and district, domicile and temporary address. The same-address checkbox copies and continuously recomputes the permanent address on the client and server. The postal address stays editable after submission.
- Preferred test centre moves to Posts Applied For. Offer district headquarters in Punjab and Sindh plus Islamabad, filtered by configured provinces. Store a stable centre ID and lock it on submission. Admin statistics show the top 15, province totals and a full table with zero counts.
- Technical qualification accepts B1, B2 and ATC together where offered, with Equivalent, Others and exclusive None. Each selected licence has its own locked training details and certificate. The PCAA section and per-organisation certificates retain their rules.
- Academic qualifications collect qualification, institute and obtained and total marks or CGPA, with two decimal places. Remove grade, percentage and certificates. The first row remains tied to the relevant qualification and locks on submission.
- All MS Office certificates and supporting experience certificates become optional. Remove the supporting degrees and result cards upload.
- Divide the form into Personal Information, Posts Applied For, Post-Specific Requirements, Supporting Documents and Review. Add page validation, Save & Continue, Back, draft Save, restored progress, offline continuation and syncing, linked review errors and submitted Update & Continue.
- Convert saved drafts and submitted applications to the revised data shape. Retain submitted historical files in the admin audit view and grandfather missing historical training details and unmapped submitted centre labels.

## Flow changes approved by the client

- The form flow is Eligibility → Declaration & Submit → Voucher → Receipt. Remove the original in-form Payment card. The server issues a voucher when submission succeeds, and the browser opens `/voucher`. The applicant pays outside the site and returns to upload a receipt.
- Use the routes /apply/personal, /apply/posts, /apply/requirements, /apply/investigation (technical selections only), /apply/documents and /apply/review. /apply resumes an allowed saved step or opens the first incomplete page.
- Show step number, name and navigation above each numbered card. Mark completed steps with a check and allow navigation up to the first incomplete step.
- Save & Continue validates the current page against its shared submit rules, links errors to fields, uploads pending files and saves the draft before moving forward. Offline saves keep a local copy and continue, then sync on reconnect. Preserve the local copy on authentication expiry.
- Back keeps locally backed-up edits. Save writes a partial draft and stays on the page. Keep save status, reload recovery, beforeunload and logout protection across routes.
- After submission, locked fields are read-only. Update & Continue uses PATCH. Review shows the submitted summary and voucher link.

Unless marked otherwise, text inputs are optional, trimmed for presence checks and have no sample pattern or length restriction. “Required” means the sample eligibility or submission handler checks it, unless a row explicitly describes a label-only requirement. The portal enforces the configured type and size limits. The application accepts a passport photograph and a single document bundle PDF. The PDF has an independent size limit.

## 1. Personal Information

City and district detail fields appear when their corresponding selection is Other.

| Label | Input, in display order | Required and validation |
|---|---|---|
| Full name | Text with name autocomplete | Required |
| Passport-size photograph | File | Required. Images only (`.jpg,.jpeg,.png`). |
| Father / husband name (as per CNIC) | Text | Required |
| Date of birth (DD/MM/YYYY) | Date | Required. The stored value is a date in YYYY-MM-DD. |
| CNIC number | Read-only text showing the account CNIC with dashes | Comes from the signed-in account. |
| Passport number (optional) | Text | Optional |
| Gender | Select with a blank initial choice, then Male, Female, Transgender | Required |
| Religion | Select Muslim or Non-Muslim | Required and locked after submission |
| Disability | Select Yes or No | Required and locked after submission |
| Mobile number | Telephone input with numeric keypad, maximum 11 characters | Required. Exactly 11 digits starting with 03. Starts with the account mobile when the application value is blank. |
| Email | Email with email autocomplete | Required. Uses sign-up validation and starts with the account email when the application value is blank. |
| Permanent address | Text, max 200, placeholder “House no., street, area / mohallah” | Required |
| Tehsil / suburb | Text | Required |
| Province | Select in appendix order, initially blank | Required |
| City | Province-filtered select and conditional Other detail (max 60) | Required |
| District | Select, initially disabled | Required. Use the selected province's list. |
| Please specify your district | Text | Visible and required only for Other. |
| Domicile | Text | Required |
| Quota | Select from `data/quotas.ts` | Required and locked after submission |
| Temporary / current address | Text, max 300, preceded by “Same as permanent address” checkbox | Required |

The postal-address hint lists permanent address, tehsil, province, city, district, domicile and temporary address in that order.

- When province is blank → disable district and show “— Select province first —”.
- When a province is selected or changed → reset district and its detail, and populate “— Select district —”, then districts in appendix order, then “Other — specify district” (value `Other`).
- The city must come from the selected province's city list or use “Other — specify city” with a city name.
- When “Same as permanent address” is checked, the temporary field is read-only and contains the permanent address, tehsil, resolved city, resolved district and province, separated by commas. Unchecking keeps the last value and restores editing. Store both the flag and final text, recomputing the text on the server when the flag is set.
- When district is Other → show and require “Please specify your district”. The entered value becomes the district in the submitted summary.
- When DOB is empty or unparseable → show “Your age will appear here once you enter your date of birth.”
- When DOB is set → render “Your age as of {today or closing date (YYYY-MM-DD)}: {X} years, {Y} months, {Z} days.” Use the configured closing date at local midnight, or today at local midnight. Subtract DOB year, month and day separately. If day is negative, decrement months and add the number of days in the month before the reference month. If month is now negative, decrement years and add 12 to months. Use the resulting whole years for the warning. Preserve the reference arithmetic even when its borrow yields an unusual day value near a short month.

## 2. Posts Applied For

Each post has its own checkbox. At least one post is needed for eligibility. “Technical posts (BPS-15 or below)” contains tech, medical and hf, in catalogue order. “Non-technical posts (BPS-15 or below)” contains nontech, it and driver, in catalogue order. Each row shows the exact label, seats, skill test and any fixed B1, B2 or ATC category. The typing and shorthand figures are catalogue data.

- B1-only and B2-only posts can be selected together. Technical Assistant (Operation Room) and Technical Assistant (Ops Investigator) each show separate B1 and B2 checkboxes. Selecting the parent post enables those choices. Choose at least one stream for each of these posts. The fee is per category. A required Preferred test centre select groups alphabetical headquarters by configured province and stores the centre ID. Punjab and Sindh each supply one centre per district. Islamabad supplies one centre.
- Show selected posts, advertised education and streams, then list the distinct fee categories and total.
- When no post is selected → hide the selected-post summary and all conditional Step 3 blocks. The post-specific walkthrough starts after at least one is selected.
- When posts change → recompute Step 3 options and requirements, and reset eligibility and declaration. Refresh the qualification choices, technical licence hint and office table.

## 3. Post-Specific Requirements

Show each applicable block once. Combine visibility across selected groups.

| Group | Technical (`techBlock`) | Office (`officeBlock`) | Driver (`driverBlock`) | Simple experience (`expRow`) |
|---|---|---|---|---|
| tech | Yes | Yes | | |
| medical | | | | Yes |
| hf | | | | Yes |
| nontech | | Yes | | Yes |
| it | | Yes, with IT rows | | Yes |
| driver | | | Yes | |

### Relevant qualification and Academic qualifications — Matric to PhD

- When posts are selected → show the required “Qualification relevant to this post” select. Use the union of `eduOptions` in catalogue order, preserving the first appearance of each option and beginning with “— Select your qualification —”. Before a post is selected the prompt is “— Select a post first —”.
- When “Others — specify” (value `others`) is selected → show and require the text field “Please specify your qualification”. Otherwise test the choice against each selected post.
- When the relevant qualification changes → update the first academic row's read-only “Qualification” label. When Others is selected, use the entered qualification or the option label if still blank.
- When “+ Add another qualification” is used → append an optional row with “Qualification” as a level select (ordered levels in the appendix, Matric initially selected). When “Other” is selected in that row → show a “Specify” text field.

| Column, left to right | Input | Validation |
|---|---|---|
| Qualification | Locked label in row 1, select and conditional text in extra rows | The separate relevant qualification select supplies row 1. |
| Institute / Board | Text | Optional |
| Obtained Marks / CGPA | Number, min 0, step 0.01, placeholder “e.g. 850 or 3.45” | Required on row 1 and on extra rows with a qualification. |
| Total Marks / CGPA | Number, min 0, step 0.01, placeholder “e.g. 1100 or 4.00” | Required on the same rows and must be positive. |

Use up to two decimal places. Obtained must be at most total. Use “Obtained marks / CGPA cannot be more than the total” for that error.

The hint reads “Add every qualification you hold, from Matric to your highest degree. The first row is the qualification relevant to this post (chosen above). For CGPA, write e.g. 3.45 out of 4.00.”

### Technical Qualification

Show B1, B2, ATS, Med, HF, Military, Equivalent/Others and Non-technical for every candidate. At least one checkbox is required. Each selected option requires an institute (120 characters). Equivalent/Others also requires a speciality. Military uses the B1, B2 or ATS speciality dropdown. Store the rows in `technical.qualifications` and lock them after submission.

### Licence

For technical posts, licence holders supply the number and confirm validity and PCAA certification.

### Technical Experience — Aviation Maintenance / Engineering Field

Start with Organisation 01 and one aircraft or helicopter row. Allow up to ten organisations, each with sector, name, and aircraft types with years and months. Extra organisations and rows can be removed. Require at least one named organisation and retain the live total.

### Air Traffic Controller Assistant Experience

Keep Sector, Training institute, Years and Months as optional fields.

### Investigation Courses (if any)

Show nine optional checkboxes in appendix order.

- Always show the optional Training institute field. Require the specification for a ticked Other course.
- For courses starting with Other, show “Specify the course” (text) beside the label. Require it when the corresponding box is ticked.

### Additional Information — Investigations (if any)

Each of the five appendix categories has an optional “Number of investigations” select (0 — none, 1–10, More than 10 with value 11) and data rows with “Aircraft / Helicopter Type” and “Registration No.” (both optional text).

- When count changes → show that many of the ten standard rows, capped at ten. Keep any standard row with either field filled visible even when the count falls.
- When “+ Add another investigation row” is used → append a row past the ten standard rows and keep it visible independently of count. There is no eligibility check for this section.

### Command on MS Office

- When the Office block is visible → show ordered rows from the appendix. When an IT post is selected → insert Networking and Hardware speciality as shown there.
- When a row is displayed → offer optional Self and Trained radios, with neither selected initially. Any Other Software row also shows “Specify software” (optional text).
- Associate answers with their software names when the selected posts insert or remove IT rows.

### Driving Licence

- When driver is selected → require “Driving Licence” (radio choices “LTV — Valid”, “HTV — Valid”, “LTV & HTV — Both Valid”). See the open question about Term 9.

### Experience — one row for each job

Start with three rows. Columns are “Organisation / Institution” (text), “Designation / Post” (text), “From” and “To” (integer year inputs, minimum 1980, sample maximum recruitment year 2026), and “Years” (editable number, min 0, step 0.5). No individual column is checked for presence.

- When “+ Add another experience row” is used → append a blank row.
- When both years parse and To ≥ From → set Years to To minus From. Otherwise the sample leaves the previous value intact. Editing Years directly remains possible.
- When any row's years change → show “Total experience: {total} years”, summing positive Years values and rounding to the nearest tenth.
- When a medical or HF post is selected → require a rounded total above zero. For other groups with this table visible, entries are optional.

## Aircraft Investigation Qualification & Experience

For selections that show technical experience, insert this page after Post-Specific Requirements. Keep the three Aircraft Accident Investigation Experience blocks and their years and institute fields at `investigationExperience`.

## Mandatory / Additional documents to be uploaded

Show the checklist in `data/documents.ts` and the testing notice. Require one PDF under `documents.bundle`. Its configured limit defaults to 10 MB.

## Review, Check Eligibility, Declaration & Submit

Summarize pages 1–4 in read-only groups with an Edit link for each. “Check My Eligibility” runs the shared rules and shows the sample result boxes. Incomplete items navigate to their page and focus the exact field. Eligible outcomes, including warnings, reveal the declaration. Edits reset eligibility and declaration before submission.


Show the 19 terms in appendix order. Use the configured fee in Term 19. The required checkbox reads “I have read and agree to the terms & conditions of the advertisement, and I declare that all information and documents given above are true and correct.”

- Enable “Submit Application” when the declaration is accepted and eligibility passes, with or without warnings. Upload pending files and send the application to the server. Map validation errors to their fields.
- After successful submission, clear the local backup and open `/voucher`. Use the issued voucher for the preview and PDF download. The individual application can be viewed or updated from the dashboard, subject to the field locks.
- Payment and receipt entry are on `/voucher`. The candidate pays outside the site using the issued bank details. Uploading the receipt changes the voucher to `unverified`. [Backend contract](backend.md#c-voucher-lifecycle).

## Appendices

### Post catalogue

| Key | Label | BPS | Seats | Group | Skill test | Advertised education | Qualification options | Licence category | Advertised experience | Typing WPM | Shorthand WPM |
|---|---|---:|---:|---|---|---|---|---|---|---:|---:|
| tech-supt | Technical Superintendent (BPS-15) | 15 | 1 | tech | Aviation knowledge test | Pre-Engineering (2nd Class / Grade C), or DAE Aerospace | Pre-Engineering (2nd Class / Grade C)<br>DAE Aerospace<br>DAE Avionics<br>Equivalent or Above<br>Bachelor<br>Master<br>Others — specify | B1 | 7 years aviation maintenance / engineering, OR 3 years aircraft investigation | — | — |
| tech-sup-ops | Technical Supervisor (Ops Investigator) (BPS-13) | 13 | 1 | tech | Aviation knowledge test | Pre-Engineering (2nd Class / Grade C), or DAE Aerospace | Pre-Engineering (2nd Class / Grade C)<br>DAE Aerospace<br>DAE Avionics<br>Equivalent or Above<br>Bachelor<br>Master<br>Others — specify | B1 | 5 years aviation maintenance / engineering, OR 2 years aircraft investigation | — | — |
| tech-sup-tech | Technical Supervisor (Tech Investigator) (BPS-13) | 13 | 1 | tech | Aviation knowledge test | Pre-Engineering (2nd Class / Grade C), or DAE Aerospace | Pre-Engineering (2nd Class / Grade C)<br>DAE Aerospace<br>DAE Avionics<br>Equivalent or Above<br>Bachelor<br>Master<br>Others — specify | B1 | 5 years aviation maintenance / engineering, OR 2 years aircraft investigation | — | — |
| tech-sup-ats | Technical Supervisor (ATS Investigator) (BPS-13) | 13 | 1 | tech | Aviation knowledge test | Pre-Engineering (2nd Class / Grade C), or DAE Aerospace | Pre-Engineering (2nd Class / Grade C)<br>DAE Aerospace<br>DAE Avionics<br>Equivalent or Above<br>Bachelor<br>Master<br>Others — specify | ATC | 5 years aviation maintenance / engineering, OR 2 years aircraft investigation | — | — |
| tech-sup-fdr | Technical Supervisor (Flight Data Recorder Tech) (BPS-13) | 13 | 1 | tech | Aviation knowledge test | Pre-Engineering (2nd Class / Grade C), or DAE Aerospace | Pre-Engineering (2nd Class / Grade C)<br>DAE Aerospace<br>DAE Avionics<br>Equivalent or Above<br>Bachelor<br>Master<br>Others — specify | B2 | 5 years aviation maintenance / engineering, OR 2 years aircraft investigation | — | — |
| tech-asst-cvr | Technical Assistant (Cockpit Voice Recorder) (BPS-11) | 11 | 1 | tech | Aviation knowledge test | Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics | Pre-Engineering (2nd Class / Grade C)<br>DAE Aerospace<br>DAE Avionics<br>Equivalent or Above<br>Bachelor<br>Master<br>Others — specify | B2 | 3 years aviation maintenance / engineering, OR 1 year aircraft investigation | — | — |
| tech-asst-wreck | Technical Assistant (Wreckage Hanger) (BPS-11) | 11 | 1 | tech | Aviation knowledge test | Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics | Pre-Engineering (2nd Class / Grade C)<br>DAE Aerospace<br>DAE Avionics<br>Equivalent or Above<br>Bachelor<br>Master<br>Others — specify | B1 | 3 years aviation maintenance / engineering, OR 1 year aircraft investigation | — | — |
| tech-asst-oproom | Technical Assistant (Operation Room) (BPS-11) | 11 | 3 | tech | Aviation knowledge test | Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics | Pre-Engineering (2nd Class / Grade C)<br>DAE Aerospace<br>DAE Avionics<br>Equivalent or Above<br>Bachelor<br>Master<br>Others — specify | B1/B2 | 3 years aviation maintenance / engineering, OR 1 year aircraft investigation | — | — |
| tech-asst-ops | Technical Assistant (Ops Investigator) (BPS-11) | 11 | 3 | tech | Aviation knowledge test | Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics | Pre-Engineering (2nd Class / Grade C)<br>DAE Aerospace<br>DAE Avionics<br>Equivalent or Above<br>Bachelor<br>Master<br>Others — specify | B1/B2 | 3 years aviation maintenance / engineering, OR 1 year aircraft investigation | — | — |
| tech-asst-tech | Technical Assistant (Tech Investigator) (BPS-11) | 11 | 3 | tech | Aviation knowledge test | Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics | Pre-Engineering (2nd Class / Grade C)<br>DAE Aerospace<br>DAE Avionics<br>Equivalent or Above<br>Bachelor<br>Master<br>Others — specify | B1 | 3 years aviation maintenance / engineering, OR 1 year aircraft investigation | — | — |
| tech-asst-ats | Technical Assistant (ATS Investigator) (BPS-11) | 11 | 3 | tech | Aviation knowledge test | Pre-Engineering (2nd Class / Grade C), or DAE Aerospace / Avionics | Pre-Engineering (2nd Class / Grade C)<br>DAE Aerospace<br>DAE Avionics<br>Equivalent or Above<br>Bachelor<br>Master<br>Others — specify | ATC | 3 years aviation maintenance / engineering, OR 1 year aircraft investigation | — | — |
| medical-asst | Medical Assistant (Medical Investigator) (BPS-11) | 11 | 1 | medical | Aviation knowledge test | Pre-Medical (Intermediate), or Diploma in Medicines | Pre-Medical (Intermediate)<br>Diploma in Medicines | — | 3 years relevant experience, OR 1 year aircraft investigation | — | — |
| hf-asst | Human Factor Assistant (HF Investigator) (BPS-11) | 11 | 1 | hf | Aviation knowledge test | Intermediate, or Diploma in Psychology | Intermediate<br>Diploma in Psychology | — | 3 years Human Factor experience, OR 1 year aircraft investigation | — | — |
| assistant | Assistant (BPS-15) | 15 | 2 | nontech | Typing test | 2nd Class Bachelor's degree | Intermediate (2nd Class)<br>Intermediate (1st Class)<br>Bachelor<br>Master<br>Equivalent<br>Others — specify | — | No experience required | 30 | — |
| steno | Steno (BPS-14) | 14 | 2 | nontech | Typing test | Intermediate | Intermediate (2nd Class)<br>Intermediate (1st Class)<br>Bachelor<br>Master<br>Equivalent<br>Others — specify | — | No experience required | 30 | 80 |
| udc | UDC (BPS-13) | 13 | 3 | nontech | Typing test | Intermediate | Intermediate (2nd Class)<br>Intermediate (1st Class)<br>Bachelor<br>Master<br>Equivalent<br>Others — specify | — | No experience required | 25–30 | — |
| it-asst | IT Assistant (BPS-12) | 12 | 1 | it | Aviation knowledge test | Intermediate in Computer Science | Intermediate in Computer Science (2nd Class)<br>Intermediate in Computer Science (1st Class)<br>Bachelor<br>Master<br>Equivalent<br>Others — specify | — | No experience required | — | — |
| driver | Staff Car Driver (BPS-4) | 4 | 5 | driver | Driving test | Primary pass (Matric preferred) | Primary<br>Matric (preferred)<br>Bachelor<br>Master<br>Equivalent<br>Others — specify | Driving licence | No experience required | — | — |

### Districts by province

- **Punjab** — Attock, Bahawalnagar, Bahawalpur, Bhakkar, Chakwal, Chiniot, Dera Ghazi Khan, Faisalabad, Gujranwala, Gujrat, Hafizabad, Jhang, Jhelum, Kasur, Khanewal, Khushab, Kot Addu, Lahore, Layyah, Lodhran, Mandi Bahauddin, Mianwali, Multan, Murree, Muzaffargarh, Narowal, Nankana Sahib, Okara, Pakpattan, Rahim Yar Khan, Rajanpur, Rawalpindi, Sahiwal, Sargodha, Sheikhupura, Sialkot, Talagang, Taunsa, Toba Tek Singh, Vehari, Wazirabad.
- **Sindh** — Badin, Dadu, Ghotki, Hyderabad, Jacobabad, Jamshoro, Karachi Central, Karachi East, Karachi South, Karachi West, Kashmore, Keamari, Khairpur, Korangi, Larkana, Malir, Matiari, Mirpur Khas, Naushahro Feroze, Qambar Shahdadkot, Sanghar, Shaheed Benazirabad (Nawabshah), Shikarpur, Sujawal, Sukkur, Tando Allahyar, Tando Muhammad Khan, Tharparkar, Thatta, Umerkot.
- **Khyber Pakhtunkhwa** — Abbottabad, Bajaur, Bannu, Bar Swat, Battagram, Buner, Charsadda, Chitral Lower, Chitral Upper, Dera Ismail Khan, Dir Lower, Dir Upper, Hangu, Haripur, Karak, Khyber, Kohat, Kohistan Lower, Kohistan Upper, Kolai-Palas, Kurram, Lakki Marwat, Malakand, Mansehra, Mardan, Mohmand, North Waziristan, Nowshera, Orakzai, Paharpur, Peshawar, Shangla, South Waziristan Lower, South Waziristan Upper, Swabi, Swat, Tank, Torghar.
- **Balochistan** — Awaran, Barkhan, Chagai, Chaman, Dera Bugti, Dukki, Gwadar, Harnai, Hub, Jafarabad, Jhal Magsi, Kachhi, Kalat, Kech, Kharan, Khuzdar, Killa Abdullah, Killa Saifullah, Kohlu, Lasbela, Loralai, Mastung, Musakhel, Nasirabad, Nushki, Panjgur, Pishin, Quetta, Sherani, Sibi, Sohbatpur, Surab, Usta Muhammad, Washuk, Zhob, Ziarat.
- **Gilgit-Baltistan** — Astore, Diamer, Ghanche, Ghizer, Gilgit, Hunza, Kharmang, Nagar, Shigar, Skardu.
- **Azad Jammu & Kashmir** — Bagh, Bhimber, Haveli, Jhelum Valley (Hattian Bala), Kotli, Mirpur, Muzaffarabad, Neelum, Poonch, Sudhnoti.
- **Islamabad (ICT)** — Islamabad.

The last choice in each list is `Other — specify district`.

### Qualification levels

Matric, Intermediate, Bachelor, Master, MPhil, PhD, DAE, Diploma, Other.

### Investigation courses

1. Aircraft Accident Investigation Course
2. Human Factor Analysis and Classification System (HFACS)
3. Safety Management System (SMS) Course
4. Flight / Aviation Safety Course
5. Quality Assurance / Management Course
6. Technical Investigation Course
7. Other
8. Other — 2nd course
9. Other — 3rd course

### Investigation experience blocks

1. Civil Aircraft Investigation Authority / Board
2. Military Aircraft Investigation Authority / Board
3. National / International Aviation Safety Department

### Additional investigation categories

1. Civil Aircraft / Helicopter — Accident Investigation
2. Civil Aircraft / Helicopter — Serious Incident
3. Civil Aircraft / Helicopter — Incident
4. Military Aircraft / Helicopter — Board of Inquiry (Accident)
5. Military Aircraft / Helicopter — Formal Investigations

### MS Office and software rows

1. Word
2. Power Point
3. Excel
4. Photoshop
5. Corel Draw
6. Other Software

Insert `Networking` and `Hardware speciality` after `Other Software` when IT Assistant is selected. Finish with `Other Software — 2nd` and `Other Software — 3rd` in either variant.

### Previous Terms & Conditions (6 December revision)

The current declaration text and advertisement sections live in `src/features/application/data/terms.ts`.

**TERMS & CONDITIONS**

1. Applicants must be Pakistani citizens and apply against their own domicile quota. Attach the domicile certificate and CNIC.
2. Age, qualifications and experience are counted as on the closing date. Age, Educational & Technical Qualifications and Experience shall be as prescribed in the approved Recruitment Rules of BASIP. Maximum age limit as prescribed under the Recruitment Rules shall be relaxed in pursuance of initial Appointment to Civil Posts (Relaxation of Upper Age Limit) Rules, 1993 (as amended from time to time).
3. Education qualifications must be HEC-recognized or have an equivalence certificate. Technical qualification / licenses and certificates (B1/B2, ATC) must be valid and certified from PCAA.
4. Experience counts only after the required qualification and must be backed by certificates on official letterhead.
5. Women, Minority and Disabled-person quotas apply per federal government policy. Disabled applicants must attach a valid certificate.
6. Late or incomplete applications will be rejected.
7. Attach attested copies of all documents and bring the originals to the test or interview. Use a separate application for each post.
8. Serving employees must apply through proper channel or submit an NOC.
9. Only shortlisted candidates will be called. No TA/DA is paid. Skill tests apply to some posts: typing for UDC / Steno / Assistant, driving for Driver (valid LTV & HTV Licence), Aviation knowledge test for technical posts.
10. All candidates included in the final shortlist for technical posts must have valid medical fitness equivalent to Class 1 Medical certification as prescribed in PCAA ANO-001-XXAM-4.0 & ICAO Annex 1 – Chapter 6
11. False information or forged documents mean disqualification or termination.
12. Canvassing leads to disqualification.
13. The IT training course applies where required
14. Selection criteria as per federal government rules, regulations and policies.
15. BASIP has a right to change, reduce or cancel posts or the process at any stage.
16. The competent authority's decision is final.
17. The advertisement is on {website} or Contact ({queries phone}) for queries.

One application submitted through this online form will cover all posts selected in Step-2, with a fee of {fee}/- charged for each post selected. A separate application along with a separate fee will be required for any post not selected here.

**Note:-**

1. Availability on 24/7 basis due to commercial flying operations continuing round the clock and nature of emergency may requires availability of investigation team at any time and place.
2. Investigation process may demand long and extended working hours, work during weekends / holidays in extreme weather conditions and difficult terrain, and prolonged extended travels.
3. Routine working condition of an office environment located [HQ BASIP & North Regional Office (Rawalpindi), Center Regional Office (Lahore) & South Regional Office (Karachi) but appointments are on probation and staff may be posted / deployed anywhere in Pakistan as and when required]

The selection is configured through `NEXT_PUBLIC_TEST_CENTRES` and locks upon submission. A previously submitted selection remains visible and valid for that application after it leaves the configured list.
