import { headquartersCity } from './cities';
import { districts } from './districts';

export const testCentreProvinces = ['Islamabad (ICT)', 'Punjab', 'Sindh'] as const;

export const allTestCentres = testCentreProvinces.flatMap((province) =>
  districts[province].map((district) => {
    const city = headquartersCity(province, district);
    const name = district === 'Shaheed Benazirabad (Nawabshah)' ? 'Shaheed Benazirabad' : district;
    return {
      id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      city,
      label: city === name ? city : city + ' (' + name + ')',
      province,
    };
  }).sort((a, b) => a.label.localeCompare(b.label, 'en')),
);
