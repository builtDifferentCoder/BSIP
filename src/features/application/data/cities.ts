import { districts, type Province } from './districts';

// District names follow the client catalogue and PBS administrative districts:
// https://www.pbs.gov.pk/wp-content/uploads/2020/07/List-of-Administrative-Districts-2023.pdf
// Headquarters and towns cross-checked against district profiles and the PBS census archive:
// https://www.pbs.gov.pk/censusarchive/
// https://khushab.punjab.gov.pk/our_history
// https://sferp.gos.pk/wp-content/uploads/2025/11/ESMP-Rehabilitation-of-District-Jasmshoro-Road-Package-4.pdf
const headquarters: Partial<Record<Province, Readonly<Record<string, string>>>> = {
  Punjab: { Khushab: 'Jauharabad', Taunsa: 'Taunsa Sharif' },
  Sindh: {
    Ghotki: 'Mirpur Mathelo', Kashmore: 'Kandhkot',
    'Karachi Central': 'Karachi', 'Karachi East': 'Karachi', 'Karachi South': 'Karachi',
    'Karachi West': 'Karachi', Keamari: 'Karachi', Korangi: 'Karachi', Malir: 'Karachi',
    'Qambar Shahdadkot': 'Qambar', 'Shaheed Benazirabad (Nawabshah)': 'Nawabshah', Tharparkar: 'Mithi',
  },
  'Khyber Pakhtunkhwa': {
    Bajaur: 'Khar', 'Bar Swat': 'Khwazakhela', Buner: 'Daggar', 'Chitral Lower': 'Chitral',
    'Chitral Upper': 'Booni', 'Dir Lower': 'Timergara', 'Dir Upper': 'Dir', Khyber: 'Landi Kotal',
    'Kohistan Lower': 'Pattan', 'Kohistan Upper': 'Dassu', 'Kolai-Palas': 'Batera', Kurram: 'Parachinar',
    Malakand: 'Batkhela', Mohmand: 'Ghalanai', 'North Waziristan': 'Miranshah',
    Orakzai: 'Kalaya', Shangla: 'Alpuri', 'South Waziristan Lower': 'Wana', 'South Waziristan Upper': 'Ladha',
    Swabi: 'Swabi', Swat: 'Saidu Sharif', Torghar: 'Judba',
  },
  Balochistan: {
    Chagai: 'Dalbandin', 'Dera Bugti': 'Dera Bugti', Jafarabad: 'Dera Allah Yar', 'Jhal Magsi': 'Gandawa',
    Kachhi: 'Dhadar', Kech: 'Turbat', Lasbela: 'Uthal', Nasirabad: 'Dera Murad Jamali',
    Sherani: 'Stano Raaghah', Washuk: 'Washuk',
  },
  'Gilgit-Baltistan': {
    Astore: 'Eidgah', Diamer: 'Chilas', Ghanche: 'Khaplu', Ghizer: 'Gahkuch', Hunza: 'Aliabad',
    Kharmang: 'Tolti', Nagar: 'Nagar Khas',
  },
  'Azad Jammu & Kashmir': {
    Haveli: 'Forward Kahuta', 'Jhelum Valley (Hattian Bala)': 'Hattian Bala',
    Neelum: 'Athmuqam', Poonch: 'Rawalakot', Sudhnoti: 'Pallandri',
  },
};

const otherTowns: Partial<Record<Province, readonly string[]>> = {
  Punjab: ['Ahmadpur East', 'Arifwala', 'Bhalwal', 'Burewala', 'Chichawatni', 'Chishtian', 'Chunian', 'Daska',
    'Dipalpur', 'Dunyapur', 'Gojra', 'Gujar Khan', 'Haroonabad', 'Hasan Abdal', 'Jaranwala', 'Kabirwala',
    'Kahuta', 'Kamalia', 'Kamoke', 'Kharian', 'Khushab', 'Kot Momin', 'Kotli Loharan', 'Kundian',
    'Mailsi', 'Minchinabad', 'Muridke', 'Pasrur', 'Pattoki', 'Pind Dadan Khan', 'Pindi Bhattian', 'Sadiqabad',
    'Sambrial', 'Samundri', 'Shakargarh', 'Shorkot', 'Taxila', 'Timman', 'Wah Cantt', 'Yazman'],
  Sindh: ['Digri', 'Dokri', 'Garhi Khuda Bakhsh', 'Gharo', 'Ghotki', 'Hala', 'Islamkot', 'Jamshoro',
    'Kamber', 'Kashmore', 'Keti Bandar', 'Khipro', 'Kingri', 'Kotri', 'Kunri', 'Mehrabpur', 'Mehar', 'Moro',
    'Nasirabad', 'Naukot', 'Pano Aqil', 'Pir Jo Goth', 'Ranipur', 'Ratodero', 'Rohri', 'Sakrand',
    'Sehwan', 'Shahdadkot', 'Shahdadpur', 'Sinjhoro', 'Tando Adam', 'Tando Bago', 'Tharu Shah'],
  'Khyber Pakhtunkhwa': ['Akora Khattak', 'Balakot', 'Bara', 'Besham', 'Chakdara', 'Dargai', 'Havelian',
    'Jamrud', 'Kalam', 'Khwaza Khela', 'Kulachi', 'Mingora', 'Paroa', 'Risalpur', 'Shabqadar', 'Topi', 'Tordher'],
  Balochistan: ['Bela', 'Dera Allah Yar', 'Duki', 'Gaddani', 'Jiwani', 'Killa Abdullah', 'Mach', 'Ormara',
    'Pasni', 'Saranan', 'Sui', 'Wadh', 'Zehri'],
  'Gilgit-Baltistan': ['Astore', 'Danyor', 'Gulmit', 'Gupis', 'Karimabad', 'Sost', 'Yasin'],
  'Azad Jammu & Kashmir': ['Abbaspur', 'Chakswari', 'Chikar', 'Dadyal', 'Dhirkot', 'Hajira', 'Kel',
    'Khuiratta', 'Rawalakot', 'Sehnsa', 'Sharda'],
};

export function headquartersCity(province: Province, district: string): string {
  return headquarters[province]?.[district] ?? district;
}

function citiesFor(province: Province) {
  return [...new Set([
    ...districts[province].map((district) => headquartersCity(province, district)),
    ...(otherTowns[province] ?? []),
  ])].sort((a, b) => a.localeCompare(b, 'en'));
}

export const cities = {
  Punjab: citiesFor('Punjab'),
  Sindh: citiesFor('Sindh'),
  'Khyber Pakhtunkhwa': citiesFor('Khyber Pakhtunkhwa'),
  Balochistan: citiesFor('Balochistan'),
  'Gilgit-Baltistan': citiesFor('Gilgit-Baltistan'),
  'Azad Jammu & Kashmir': citiesFor('Azad Jammu & Kashmir'),
  'Islamabad (ICT)': citiesFor('Islamabad (ICT)'),
} satisfies Record<Province, readonly string[]>;
