import { publicEnv } from '@/lib/env';

const existingTestCenters = [
  'Lahore',
  'Rawalpindi',
  'Faisalabad',
  'Gujranwala',
  'Gujrat',
  'Multan',
  'Bahawalpur',
  'Dera Ghazi Khan',
  'Sargodha',
  'Sahiwal',
  'Karachi',
  'Hyderabad',
  'Sukkur',
  'Larkana',
  'Mirpur Khas',
  'Nawabshah',
  'Peshawar',
  'Mardan',
  'Saidu Sharif',
  'Abbottabad',
  'Kohat',
  'Bannu',
  'Dera Ismail Khan',
  'Quetta',
  'Pishin',
  'Khuzdar',
  'Uthal (Lasbela)',
  'Turbat',
  'Dera Murad Jamali',
  'Kharan',
  'Sibi',
  'Zhob',
  'Loralai',
  'Rakhni',
  'Muzaffarabad',
  'Mirpur',
  'Rawalakot',
  'Gilgit',
  'Skardu',
  'Chilas',
] as const;

export const testCenters: readonly string[] = publicEnv.NEXT_PUBLIC_TEST_CENTRES ?? existingTestCenters;

export function testCentreChoices(saved?: string) {
  return saved && !testCenters.includes(saved) ? [...testCenters, saved] : testCenters;
}
