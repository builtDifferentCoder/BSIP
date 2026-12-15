export type NewspaperNotice = {
  label: string;
  /** Publication date, shown after the label. */
  date: string;
  /** Image served from the public directory. */
  path: string;
  downloadName: string;
  isNew?: boolean;
  subtitle?: string;
};

/** Newspaper notices on the homepage, in display order. Add an entry here to show another row. */
export const newspaperNotices: readonly NewspaperNotice[] = [
  {
    label: 'Advertisement — Daily Dawn',
    date: '09 Dec 2026',
    path: '/downloads/newspapers/dawn-advertisement-2026-12-09.jpg',
    downloadName: 'BASIP-Advertisement-Dawn-09-12-2026.jpg',
  },
  {
    label: 'Advertisement — Daily Jang',
    date: '09 Dec 2026',
    path: '/downloads/newspapers/jang-advertisement-2026-12-09.jpg',
    downloadName: 'BASIP-Advertisement-Jang-09-12-2026.jpg',
  },
  {
    label: 'Advertisement — Daily Independent, Quetta',
    date: '09 Dec 2026',
    path: '/downloads/newspapers/daily-independent-quetta-advertisement-2026-12-09.jpg',
    downloadName: 'BASIP-Advertisement-Daily-Independent-Quetta-09-12-2026.jpg',
  },
  {
    label: 'Corrigendum — Daily Dawn',
    date: '12 Dec 2026',
    path: '/downloads/newspapers/dawn-corrigendum-2026-12-12.jpg',
    downloadName: 'BASIP-Corrigendum-Dawn-12-12-2026.jpg',
    isNew: true,
    subtitle: 'Last date extended to 24 December 2026',
  },
];
