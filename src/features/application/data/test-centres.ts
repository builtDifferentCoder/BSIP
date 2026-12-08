// Test centres: the divisional headquarters cities supplied by the client (7 Dec 2026).
export const testCentreProvinces = ['Punjab', 'Khyber Pakhtunkhwa', 'Sindh', 'Balochistan', 'Islamabad (ICT)'] as const;
type TestCentreProvince = (typeof testCentreProvinces)[number];

const divisionCities: Record<TestCentreProvince, readonly string[]> = {
  Punjab: ['Bahawalpur', 'Dera Ghazi Khan', 'Faisalabad', 'Gujranwala', 'Gujrat', 'Lahore', 'Multan', 'Rawalpindi', 'Sahiwal', 'Sargodha'],
  'Khyber Pakhtunkhwa': ['Abbottabad', 'Bannu', 'Dera Ismail Khan', 'Kohat', 'Mardan', 'Peshawar', 'Saidu Sharif (Swat)'],
  Sindh: ['Hyderabad', 'Karachi', 'Larkana', 'Mirpur Khas', 'Nawabshah', 'Sukkur'],
  Balochistan: ['Quetta'],
  'Islamabad (ICT)': ['Islamabad'],
};

export const allTestCentres = testCentreProvinces.flatMap((province) =>
  divisionCities[province].map((label) => ({
    id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    label,
    province,
  })),
);
