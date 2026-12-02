const terms = [
  "Applicants must be Pakistani citizens and apply against their own domicile quota. Attach the domicile certificate and CNIC.",
  "Age, qualifications and experience are counted as on the closing date. Age relaxation is as per Government rules.",
  "Qualifications must be HEC-recognized or have an equivalence certificate. Technical licences and certificates (B1/B2, ATC) must be valid and certified from PCAA.",
  "Experience counts only after the required qualification and must be backed by certificates on official letterhead.",
  "Minority and disabled-person quotas apply per policy. Disabled applicants must attach a valid certificate.",
  "Late or incomplete applications will be rejected.",
  "Attach attested copies of all documents and bring the originals to the test or interview. Use a separate application for each post.",
  "Serving employees must apply through proper channel or submit an NOC.",
  "Only shortlisted candidates will be called. No TA/DA is paid. Skill tests apply to some posts: typing for UDC / Steno Typist / Assistant; driving for Driver (valid LTV & HTV licence); Aviation knowledge test for technical posts.",
  "All candidates included in the final shortlist for technical posts must have valid medical fitness equivalent to Class 1 Medical certification as prescribed in PCAA ANO-001-XXAM-4.0 & ICAO Annex 1 – Chapter 6.",
  "False information or forged documents mean disqualification or termination.",
  "Canvassing leads to disqualification.",
  "Availability on 24/7 basis due to commercial flying operations continuing round the clock; the nature of emergency may require availability of the investigation team at any time and place.",
  "Investigation process may demand long and extended working hours, work during weekends / holidays in extreme weather conditions and difficult terrain, and prolonged extended travels.",
  "Routine working conditions of an office environment located at HQ BASIP & North Regional Office (Rawalpindi), Centre Regional Office (Lahore) & South Regional Office (Karachi); appointments are on probation and staff may be posted / deployed anywhere in Pakistan.",
  "The IT training course applies where required.",
  "BASIP has a right to change, reduce or cancel posts or the process at any stage.",
  "The competent authority's decision is final.",
  "On this online form, one application covers all posts ticked in Step 2; the fee is {feePerPost} per post ticked. A separate application with a separate fee is required for any post not ticked here."
] as const;

export function termsFor(feePerPost: number, currencyLabel: string): string[] {
  const formattedFee = `${currencyLabel} ${new Intl.NumberFormat('en-PK').format(feePerPost)}`;
  return terms.map((term) => term.replace('{feePerPost}', () => formattedFee));
}
