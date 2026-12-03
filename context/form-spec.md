# Application form specification

The application is one page at `/apply`. Read [Eligibility rules](eligibility-rules.md) for gating and [Open questions](open-questions.md) for implementation defaults. Use the approved reference for the form layout and copy where this specification gives no revisions.

## Flow changes approved by the client

- The form flow is Eligibility → Declaration & Submit → Voucher → Receipt. Remove the original in-form Payment card. The server issues a voucher when submission succeeds, and the browser opens `/voucher`. The applicant pays outside the site and returns to upload a receipt.
- Keep seven numbered cards. Cards 1–4 cover Personal Information, Posts Applied For, Post-Specific Requirements and Supporting Documents. Keep Test Centers as Card 5, Check Eligibility as Card 6 and Declaration & Submit as Card 7. An eligible result, with or without warnings, reveals Card 7. Edits to Cards 1–5 reset eligibility and declaration before submission.
- Add one navy “Save” button at the bottom of each of Cards 1–4. Each button saves the entire current draft, including the test center when selected. Show the muted “Saved at …” line or the appropriate saving, unsaved or offline status. Back up unsaved changes on the device and restore them after refresh, offline use or session expiry. See [backend contract](backend.md#h-local-backup-and-sessions).
- On a submitted application, show locked fields as read-only, keep permitted fields editable and change the Save actions to “Update application”. Replace the eligibility and declaration cards with a confirmation and a voucher link. See [locked fields](backend.md#d-fields-locked-after-submission).
- Keep the approved licence exclusion, required test center and Technical Qualification fields and date rules specified below. Use these section names and requirements when an example in a later implementation prompt uses older numbering or fields.

Unless marked otherwise, text inputs are optional, trimmed for presence checks and have no sample pattern or length restriction. “Required” means the sample eligibility or submission handler checks it, unless a row explicitly describes a label-only requirement. Image/PDF uploads accept `.jpg,.jpeg,.png,.pdf`. The Step 4 hint advertises a 5 MB per-file limit. The sample does not check size or inspect content. The portal enforces the configured type and size limits. Uploads are single-file unless marked multiple.

## 1. Personal Information

All fields show for every candidate except the district detail field.

| Label | Input, in display order | Required and validation |
|---|---|---|
| Full name | Text with name autocomplete | Required |
| Passport-size photograph — white background | File | Required. Images only (`.jpg,.jpeg,.png`). |
| Father / husband name (as per CNIC) | Text | Required |
| Date of birth (DD/MM/YYYY) | Date | Required. The stored value is a date in YYYY-MM-DD. |
| CNIC number (13 digits, without dashes) | Text with numeric keypad, maximum 13 characters | Required. Exactly 13 digits. |
| Passport number (optional) | Text | Optional |
| CNIC — front | Image/PDF file | Required |
| CNIC — back | Image/PDF file | Required |
| Gender | Select with a blank initial choice, then Male, Female, Transgender | Required |
| Mobile number | Telephone input with numeric keypad, maximum 11 characters | Required. Exactly 11 digits starting with 03. |
| Email (optional) | Email with email autocomplete | Optional. Use the native email input. The sample eligibility handler does not check it. |
| House no. | Text | Required |
| Street no. | Text | Optional |
| Tehsil / suburb | Text | Required |
| City | Text | Required |
| Province | Select in appendix order, initially blank | Required |
| District | Select, initially disabled | Required. Use the selected province's list. |
| Please specify your district | Text | Visible and required only for Other. |
| Domicile | Text | Required |
| Domicile — scanned picture | Image/PDF file | Required |

The postal-address hint reads “In the order given in the specification: House No., Street No., Tehsil / Suburb, City, Province, District, Domicile. Province is asked before District so the district list for that province appears automatically.”

- When province is blank → disable district and show “— Select province first —”.
- When a province is selected or changed → reset district and its detail, and populate “— Select district —”, then districts in appendix order, then “Other — specify district” (value `Other`).
- When district is Other → show and require “Please specify your district”. The entered value becomes the district in the submitted summary.
- When DOB is empty or unparseable → show “Your age will appear here once you enter your date of birth.”
- When DOB is set → render “Your age as of {today or closing date (YYYY-MM-DD)}: {X} years, {Y} months, {Z} days.” Use the configured closing date at local midnight, or today at local midnight. Subtract DOB year, month and day separately. If day is negative, decrement months and add the number of days in the month before the reference month. If month is now negative, decrement years and add 12 to months. Use the resulting whole years for the warning. Preserve the reference arithmetic even when its borrow yields an unusual day value near a short month.

## 2. Posts Applied For

Each post has its own checkbox. At least one post is needed for eligibility. “Technical posts (BPS-15 to BPS-11)” contains tech, medical and hf, in catalogue order. “Non-technical posts (BPS-15 to BPS-04)” contains nontech, it and driver, in catalogue order. Each row shows the exact label, seats, fee, skill test and the technical licence category when present. The typing and shorthand figures are catalogue data.

- Selecting any B1-only post disables all B2-only checkboxes. Selecting any B2-only post disables all B1-only checkboxes. Removing the last selection in the blocking category re-enables the other category. B1/B2 posts can be selected alone or with either exclusive category, and do not disable either category by themselves. Other post categories are unaffected.
- Display a sample-style notice in this card explaining which licence category is unavailable. Eligibility and submission reject a selection containing both exclusive categories.
- When one or more posts are selected → show the count, each selected label with fee, skill test, advertised education and technical licence category if present, and the total. Calculate the total from the configured per-post fee × count, and derive the examples for two and three posts from that same fee.
- When no post is selected → hide the selected-post summary and all conditional Step 3 blocks. The post-specific walkthrough starts after at least one is selected.
- When posts change → recompute Step 3 options and requirements, and reset eligibility and declaration. Rebuild the qualification choices, technical radios and office table as in the sample.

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
| Grade / GPA | Text | Optional |
| Marks Obtained | Number, minimum 0, default integer step | Optional |
| Total Marks | Number, minimum 0, default integer step | Optional |
| % | Read-only text | Show `(obtained / total × 100)` to one decimal plus `%` whenever both numbers are positive. Otherwise blank. |
| Certificate | Image/PDF file | Required in row 1 only. |

### Technical Qualification

- When any tech post is selected → show the block. Build required radios from technical `licCat` in selected catalogue order. Expand B1/B2 to B1 then B2 and deduplicate. Display ATC as “ATC Course Qualified”. Append Equivalent, Others and None. The hint names the selected categories separated by ` / `.
- When a technical qualification other than None is selected → show and require “Name of training institute” (text with placeholder “Name of the training institute”), “Name of supervisor” (text), “Technical qualification certificate” (image/PDF file), “From” (date), and “To” (date), in that order. Equivalent and Others use the same fields.
- Limit the From date to today in the applicant's local time. If To is entered, use the earlier of today and To as the latest From date. The To date may equal the From date and must not precede it. Show the duration beneath the dates in calendar years, months and days when both dates are valid.
- Before a technical qualification is selected, or when None is selected → hide and disable all five training fields.
- When None is selected → use the consequence text “If you select None, your application will still be accepted — but you will be automatically rejected for the examination test.” The eligibility check skips training and PCAA evidence, but still checks technical experience and courses.

### PCAA Licence

- When the optional “I am a PCAA licence holder.” checkbox is checked → show “PCAA licence number” (text) and “My licence is valid & PCAA certified.” (checkbox). Both are checked for eligibility when the technical qualification is a non-None selection. An unchecked validity box fails eligibility.
- When validity is checked for a holder → show “Licence photograph” and “Valid-upto photograph” (image/PDF files), both required in the applicable eligibility branch.
- When holder is unchecked → hide number, validity and both files. Reset the validity checkbox as in the sample.

### Technical Experience — Aviation Maintenance / Engineering Field

Show four panels, “Organisation 01” to “Organisation 04”. At least one must be named. Each has “Name of organisation” (text), “Sector” (select with blank, Civil, Military), four initial aircraft/helicopter rows and “Experience certificate — Organisation 0N” (image/PDF file).

- When an organisation is named → require its certificate on its letterhead signed by Head of HR. The sample does not validate sector or individual rows.
- When “+ Add another aircraft / helicopter row” is used → append a row inside that organisation with “Aircraft / Helicopter Type” (text), “Years” (number, min 0, step 0.5) and “Months” (integer, 0–11).
- When row durations change → update “Total technical experience: {total} years”, combining years + months ÷ 12 across all rows and rounding to the nearest tenth. Apply no threshold.

### Air Traffic Controller Assistant Experience

Optional by default. Show “Sector” (blank/Civil/Military select), “Training institute” (text), “Years” (number, min 0, step 0.5), “Months” (integer, 0–11) and “ATC qualification certificate” (image/PDF file).

- When sector or institute is entered → require the certificate. A duration on its own does not trigger the requirement.

### Aircraft Accident Investigation Experience

Show three fixed panels in appendix order, each with “No. of years” (number, min 0, step 0.5), “Institute” (text) and “Experience certificate” (image/PDF file).

- When a panel has positive years → require its certificate. Sum the three numeric durations and round to the nearest tenth for the investigation total. The sample uses that total in CSV.

### Investigation Courses (if any)

Show nine optional checkboxes in appendix order.

- Always show “Training institute” (optional text) and “Certificate” (image/PDF file) for each course. When ticked → require its certificate.
- For courses starting with Other, show “Specify the course” (text) beside the label. Require it when the corresponding box is ticked.

### Additional Information — Investigations (if any)

Each of the five appendix categories has an optional “Number of investigations” select (0 — none, 1–10, More than 10 with value 11) and data rows with “Aircraft / Helicopter Type” and “Registration No.” (both optional text).

- When count changes → show that many of the ten standard rows, capped at ten. Keep any standard row with either field filled visible even when the count falls.
- When “+ Add another investigation row” is used → append a row past the ten standard rows and keep it visible independently of count. There is no eligibility check for this section.

### Command on MS Office

- When the Office block is visible → show ordered rows from the appendix. When an IT post is selected → insert Networking and Hardware speciality as shown there.
- When a row is displayed → offer optional Self and Trained radios, with neither selected initially. Any Other Software row also shows “Specify software” (optional text).
- Show “Qualification Certificate (if trained)” (image/PDF file) for every row. Require it only when Trained is selected.
- Keep answers and pending certificates attached to their software names when changes to the selected posts insert or remove the IT rows. Saving stores the rows applicable to the selected posts.

### Driving Licence

- When driver is selected → require “Driving Licence” (radio choices “LTV — Valid”, “HTV — Valid”, “LTV & HTV — Both Valid”) and both image/PDF files “Licence — front side” and “Licence — back side”. See the open question about Term 9.

### Experience — one row for each job

Start with three rows. Columns are “Organisation / Institution” (text), “Designation / Post” (text), “From” and “To” (integer year inputs, minimum 1980, sample maximum recruitment year 2026), and “Years” (editable number, min 0, step 0.5). No individual column is checked for presence.

- When “+ Add another experience row” is used → append a blank row.
- When both years parse and To ≥ From → set Years to To minus From. Otherwise the sample leaves the previous value intact. Editing Years directly remains possible.
- When any row's years change → show “Total experience: {total} years”, summing positive Years values and rounding to the nearest tenth.
- When a medical or HF post is selected → require a rounded total above zero and a Step 4 experience certificate. For other groups with this table visible, entries are optional.

## 4. Supporting Documents

| Label | Input | Validation |
|---|---|---|
| Academic degrees / result cards | Multiple image/PDF files | At least one required, independently of the first academic row certificate. |
| Experience certificate(s) | Multiple image/PDF files | Mark required when any selected catalogue post advertises experience (`exp > 0`). Eligibility checks this upload for medical and HF. See open questions for technical-only selections. |

Show the note that the photograph, both CNIC sides and domicile scan are attached in Step 1.

## 5. Test Centers

Show a required, single-choice “Test center” dropdown below Supporting Documents. Start with an empty “— Select a test center —” option, followed by the configured test centres in order. A valid selection is required for eligibility. Changing the selection before submission invalidates prior eligibility and declaration. Save the selection with the application and show it in the submission confirmation.

## 6. Check Eligibility

The sample button “Check My Eligibility” runs the rules in [eligibility-rules.md](eligibility-rules.md). Show incomplete items, reasons for ineligibility, warnings with permission to proceed, or success. Declaration becomes available after eligibility with or without warnings.

## 7. Declaration & Submit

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

### Terms & Conditions (from the BASIP advertisement)

1. Applicants must be Pakistani citizens and apply against their own domicile quota. Attach the domicile certificate and CNIC.
2. Age, qualifications and experience are counted as on the closing date. Age relaxation is as per Government rules.
3. Qualifications must be HEC-recognized or have an equivalence certificate. Technical licences and certificates (B1/B2, ATC) must be valid and certified from PCAA.
4. Experience counts only after the required qualification and must be backed by certificates on official letterhead.
5. Minority and disabled-person quotas apply per policy. Disabled applicants must attach a valid certificate.
6. Late or incomplete applications will be rejected.
7. Attach attested copies of all documents and bring the originals to the test or interview. Use a separate application for each post.
8. Serving employees must apply through proper channel or submit an NOC.
9. Only shortlisted candidates will be called. No TA/DA is paid. Skill tests apply to some posts: typing for UDC / Steno Typist / Assistant; driving for Driver (valid LTV & HTV licence); Aviation knowledge test for technical posts.
10. All candidates included in the final shortlist for technical posts must have valid medical fitness equivalent to Class 1 Medical certification as prescribed in PCAA ANO-001-XXAM-4.0 & ICAO Annex 1 – Chapter 6.
11. False information or forged documents mean disqualification or termination.
12. Canvassing leads to disqualification.
13. Availability on 24/7 basis due to commercial flying operations continuing round the clock; the nature of emergency may require availability of the investigation team at any time and place.
14. Investigation process may demand long and extended working hours, work during weekends / holidays in extreme weather conditions and difficult terrain, and prolonged extended travels.
15. Routine working conditions of an office environment located at HQ BASIP & North Regional Office (Rawalpindi), Centre Regional Office (Lahore) & South Regional Office (Karachi); appointments are on probation and staff may be posted / deployed anywhere in Pakistan.
16. The IT training course applies where required.
17. BASIP has a right to change, reduce or cancel posts or the process at any stage.
18. The competent authority's decision is final.
19. On this online form, one application covers all posts ticked in Step 2; the fee is Rs. 1,500 per post ticked. A separate application with a separate fee is required for any post not ticked here.

The selection is configured through `NEXT_PUBLIC_TEST_CENTRES` and locks upon submission. A previously submitted selection remains visible and valid for that application after it leaves the configured list.
