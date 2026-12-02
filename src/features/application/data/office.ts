export const officeBase = [
  "Word",
  "Power Point",
  "Excel",
  "Photoshop",
  "Corel Draw",
  "Other Software"
] as const;
export const officeIT = ['Networking', 'Hardware speciality'] as const;
export const officeOther = ['Other Software — 2nd', 'Other Software — 3rd'] as const;
export const officeSoftware = [...officeBase, ...officeIT, ...officeOther] as const;
