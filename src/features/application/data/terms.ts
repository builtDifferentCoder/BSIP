import { formatMoney, site } from '@/config/site';

const copy = [
  [
    "Applicants must be Pakistani citizens and apply against their own domicile quota. Attach the domicile certificate and CNIC.",
    "Age, qualifications and experience are counted as on the closing date. Age, Educational & Technical Qualifications and Experience shall be as prescribed in the approved Recruitment Rules of BASIP. Maximum age limit as prescribed under the Recruitment Rules shall be relaxed in pursuance of initial Appointment to Civil Posts (Relaxation of Upper Age Limit) Rules, 1993 (as amended from time to time).",
    "Education qualifications must be HEC-recognized or have an equivalence certificate. Technical qualification / licenses and certificates (B1/B2, ATC) must be valid and certified from PCAA.",
    "Experience counts only after the required qualification and must be backed by certificates on official letterhead.",
    "Women, Minority and Disabled-person quotas apply per federal government policy. Disabled applicants must attach a valid certificate.",
    "Late or incomplete applications will be rejected.",
    "Attach attested copies of all documents and bring the originals to the test or interview. Use a separate application for each post.",
    "Serving employees must apply through proper channel or submit an NOC.",
    "Only candidates eligible for the post applied for will be called for the test. Thereafter, candidates will be shortlisted for the skill test / interview on merit in the written test. No TA/DA is paid. Skill tests apply to some posts: typing for UDC / Steno / Assistant, driving for Driver (valid LTV & HTV Licence), Aviation knowledge test for technical posts.",
    "All candidates included in the final shortlist for technical posts must have valid medical fitness equivalent to Class 1 Medical certification as prescribed in PCAA ANO-001-XXAM-4.0 & ICAO Annex 1 – Chapter 6.",
    "False information or forged documents mean disqualification or termination.",
    "Canvassing leads to disqualification.",
    "The IT training course applies where required",
    "Selection criteria as per federal government rules, regulations and policies.",
    "BASIP has a right to change, reduce or cancel posts or the process at any stage.",
    "A single common written test (objective / MCQ-based, same syllabus) shall be held for all each category of posts (B1, B2, ATS, Med, HF, Assistant, UDC, Steno, IT & driver) in this advertisement. A candidate who applies for more than one post in each category shall appear in the test once only, and the marks obtained shall be used for each post applied for. A separate merit list shall be prepared for each post and quota, and a candidate shall be considered for a post only if he / she meets the eligibility conditions of that post (including technical qualification and experience as on the closing date).",
    "A candidate shall be appointed against one post only. A candidate who qualifies for more than one post shall be considered against the post highest in BPS for which he / she qualifies, and shall stand removed from the merit list(s) of the remaining post(s).",
    "The competent authority's decision is final.",
    "The advertisement is on {website} or Contact ({queries phone}) for queries.",
    "NTAS is testing agency responsible for conduct of written tests as per federal government rules."
  ],
  [
    "Availability on 24/7 basis due to commercial flying operations continuing round the clock and nature of emergency may requires availability of investigation team at any time and place.",
    "Investigation process may demand long and extended working hours, work during weekends / holidays in extreme weather conditions and difficult terrain, and prolonged extended travels.",
    "Routine working condition of an office environment located at HQ BASIP & North Regional Office (Rawalpindi), Centre Regional Office (Lahore) & South Regional Office (Karachi), but appointments are on probation and staff may be posted / deployed anywhere in Pakistan as and when required."
  ],
  [
    "All applications must be submitted online through Noble Training and Assessment Services website {website}.",
    "The Testing Agency shall upload the syllabus and test scheme on its website ({website}) before the last date for submission of applications. Candidates are advised to regularly visit the NTAS website ({website}) to check the syllabus and download and print their Roll No Slip for the test.",
    "Detailed General Instructions / guidelines to apply online are available on the NTAS website ({website}).",
    "No manual application will be accepted for General Recruitment cases.",
    "Candidates may apply for more than one post."
  ],
  [
    "The application and testing fee shall be {fee}/- per category of posts applied for, irrespective of the number of posts or specialties applied for within the same category. For the purpose of application processing and testing, the following ten (10) categories shall apply: B1, B2, ATS, Medical, Human Factors (HF), Assistant, UDC, Steno typist, IT and Driver. A candidate applying for one or more categories shall be required to submit only one application, clearly indicating all the categories and respective posts/specialties applied for. However, a separate application and testing fee of {fee}/- shall be payable for each category applied for, as applications pertaining to different categories shall be scrutinized, evaluated and ranked independently. A candidate applying for multiple posts or specialties within the same category shall pay the application and testing fee only once and shall appear in one common test for that category, subject to fulfilment of the prescribed eligibility criteria for the respective posts or specialties. Candidates applying for different categories shall appear in a separate test for each category. The application and testing fee shall be non-refundable and non-transferable, except where the recruitment process for the applicable category is cancelled by BASIP.",
    "Candidates shall pay the fee into the bank account as specified on the Fee Voucher through any of the following methods: (Jazz Cash , Easypaisa, ATM, other mobile banking applications)."
  ],
  [
    "The schedule of test and syllabus shall be issued on official website of NTAS i.e., {website}",
    "It will be mandatory for the candidates to bring original CNIC, and download hard copy of Roll No Slip at the time of Test.",
    "Cell phones, tabs and any gadgets are prohibited.",
    "Change of Centre: The requests for change of center after closing date will not be entertained."
  ],
  [
    "The last date for submission of applications is {closing date formatted like \"(Tuesday) 22nd December, 2026\"}."
  ],
  [
    "It is personal responsibility of all candidates to be aware of the fact that primary source of information relating to all stages of recruitment process is official website of NTAS {website}. Therefore, the website {website} must be frequently visited by the candidates for being informed about test schedules, syllabus, Roll No Slips, documents submission notice and interview call etc. In case a candidate remains unaware of any information uploaded on the official website, the NTAS shall not be responsible in any manner, what so ever."
  ]
];

function advertisedClosingDate(value: string) {
  if (!value) return site.closingDateLabel;
  const date = new Date(value + 'T00:00:00Z');
  const day = date.getUTCDate();
  const suffix = day >= 11 && day <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th';
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(date);
  const month = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(date);
  return '(' + weekday + ') ' + day + suffix + ' ' + month + ', ' + date.getUTCFullYear();
}

export const testSelectionNotice = copy[0][8];

export function termsFor(feePerPost = site.feePerPost) {
  const insert = (paragraph: string) => paragraph.replaceAll('{website}', () => site.contactWebsite)
    .replaceAll('{queries phone}', () => site.queriesPhone)
    .replaceAll('{fee}', () => formatMoney(feePerPost))
    .replace(/\{closing date[^}]*}/g, () => advertisedClosingDate(site.closingDate));
  const headings = ['How to apply', 'Application and Testing Fee', 'Conduct of Test', 'Last date', 'Disclaimer'];
  const sections = headings.map((heading, index) => ({ heading, paragraphs: copy[index + 2].map(insert) }));
  return { terms: copy[0].map(insert), notes: copy[1].map(insert), sections };
}
