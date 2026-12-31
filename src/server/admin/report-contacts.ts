import { csvCell } from '@/features/admin/reports';

// The uploaded contact template has two identical phone headings. Only the first holds the mobile.
export const contactHeaders = [
  'Name Prefix', 'First Name', 'Middle Name', 'Last Name', 'Name Suffix', 'Phonetic First Name',
  'Phonetic Middle Name', 'Phonetic Last Name', 'Nickname', 'File As', 'E-mail 1 - Label', 'E-mail 1 - Value',
  'Phone 1 - Value', 'Phone 1 - Value', 'Address 1 - Label', 'Address 1 - Country', 'Address 1 - Street',
  'Address 1 - Extended Address', 'Address 1 - City', 'Address 1 - Region', 'Address 1 - Postal Code',
  'Address 1 - PO Box', 'Organization Name', 'Organization Title', 'Organization Department', 'Birthday',
  'Event 1 - Label', 'Event 1 - Value', 'Relation 1 - Label', 'Relation 1 - Value', 'Website 1 - Label',
  'Website 1 - Value', 'Custom Field 1 - Label', 'Custom Field 1 - Value', 'Notes', 'Labels',
];

type Contact = { name: string; email: string; mobile: string | null };

function internationalMobile(mobile: string | null) {
  const digits = mobile?.replace(/[\s-]/g, '') ?? '';
  const match = /^(?:0|\+?92)(3\d{9})$/.exec(digits);
  return match ? '+92' + match[1] : '';
}

export function contactCells(person: Contact) {
  const cells = contactHeaders.map(() => '');
  // Keep the registered full name intact instead of guessing family name boundaries.
  cells[1] = person.name;
  cells[11] = person.email;
  cells[12] = internationalMobile(person.mobile);
  return cells;
}

export function contactsCsv(people: Contact[]) {
  const rows = [contactHeaders.map(csvCell).join(',')];
  for (const person of people) {
    rows.push(contactCells(person).map((value, column) =>
      column === 12 && /^\+923\d{9}$/.test(value) ? '"' + value + '"' : csvCell(value)).join(','));
  }
  return '\uFEFF' + rows.join('\r\n') + '\r\n';
}
