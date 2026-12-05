import { formatMoney, site } from '@/config/site';

export function termsFor(feePerPost = site.feePerPost) {
  return {
    terms: [
      "Applicants must be Pakistani citizens and apply against their own domicile quota. Attach the domicile certificate and CNIC.",
      "Age, qualifications and experience are counted as on the closing date. Age, Educational & Technical Qualifications and Experience shall be as prescribed in the approved Recruitment Rules of BASIP. " + site.ageRelaxation,
      "Education qualifications must be HEC-recognized or have an equivalence certificate. Technical qualification / licenses and certificates (B1/B2, ATC) must be valid and certified from PCAA.",
      "Experience counts only after the required qualification and must be backed by certificates on official letterhead.",
      "Women, Minority and Disabled-person quotas apply per federal government policy. Disabled applicants must attach a valid certificate.",
      "Late or incomplete applications will be rejected.",
      "Attach attested copies of all documents and bring the originals to the test or interview. Use a separate application for each post.",
      "Serving employees must apply through proper channel or submit an NOC.",
      "Only shortlisted candidates will be called. No TA/DA is paid. Skill tests apply to some posts: typing for UDC / Steno / Assistant, driving for Driver (valid LTV & HTV Licence), Aviation knowledge test for technical posts.",
      "All candidates included in the final shortlist for technical posts must have valid medical fitness equivalent to Class 1 Medical certification as prescribed in PCAA ANO-001-XXAM-4.0 & ICAO Annex 1 – Chapter 6",
      "False information or forged documents mean disqualification or termination.",
      "Canvassing leads to disqualification.",
      "The IT training course applies where required",
      "Selection criteria as per federal government rules, regulations and policies.",
      "BASIP has a right to change, reduce or cancel posts or the process at any stage.",
      "The competent authority's decision is final.",
      `The advertisement is on ${site.contactWebsite} or Contact (${site.queriesPhone}) for queries.`,
    ],
    feeParagraph: `One application submitted through this online form will cover all posts selected in Step-2, with a fee of ${formatMoney(feePerPost)}/- charged for each post selected. A separate application along with a separate fee will be required for any post not selected here.`,
    notes: [
      "Availability on 24/7 basis due to commercial flying operations continuing round the clock and nature of emergency may requires availability of investigation team at any time and place.",
      "Investigation process may demand long and extended working hours, work during weekends / holidays in extreme weather conditions and difficult terrain, and prolonged extended travels.",
      "Routine working condition of an office environment located [HQ BASIP & North Regional Office (Rawalpindi), Center Regional Office (Lahore) & South Regional Office (Karachi) but appointments are on probation and staff may be posted / deployed anywhere in Pakistan as and when required]",
    ],
  };
}
