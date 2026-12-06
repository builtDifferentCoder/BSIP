import { cities } from './cities';
import { provinces, type Province } from './districts';

// Domicile choices: every city/town in the province city lists, plus the former FATA
// agencies and Frontier Regions (still printed on older domicile certificates).
// Gilgit-Baltistan comes from the GB city list.
const fata = [
  'Bajaur', 'Khyber', 'Kurram', 'Mohmand', 'North Waziristan', 'Orakzai', 'South Waziristan',
  'FR Bannu', 'FR Dera Ismail Khan', 'FR Kohat', 'FR Lakki Marwat', 'FR Peshawar', 'FR Tank',
] as const;

const FATA_GROUP = 'FATA (Merged Districts)';
const order: readonly (Province | typeof FATA_GROUP)[] = [
  'Punjab', 'Sindh', 'Khyber Pakhtunkhwa', FATA_GROUP, 'Balochistan',
  'Gilgit-Baltistan', 'Azad Jammu & Kashmir', 'Islamabad (ICT)',
];

const counts = new Map<string, number>();
for (const province of provinces) for (const city of cities[province]) counts.set(city, (counts.get(city) ?? 0) + 1);

export type DomicileChoice = { id: string; label: string };

export const domicileGroups: { province: string; choices: DomicileChoice[] }[] = order.map((group) => {
  if (group === FATA_GROUP) {
    return { province: group, choices: fata.map((name) => ({ id: `${name} (FATA)`, label: name })) };
  }
  return {
    province: group,
    // A town name used in two provinces keeps the province in its stored value.
    choices: cities[group].map((city) => ({ id: (counts.get(city) ?? 0) > 1 ? `${city} (${group})` : city, label: city })),
  };
});

const domicileIds = new Set(domicileGroups.flatMap(({ choices }) => choices.map(({ id }) => id)));

export function isDomicile(value: unknown): boolean {
  return typeof value === 'string' && domicileIds.has(value);
}
