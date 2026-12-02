export function trainingDateError(from: number, to: number, today: number) {
  if (from > today) return 'future-start';
  if (from > to) return 'date-order';
  return null;
}

/** Format a calendar duration between two native date input values in UTC. */
export function trainingDuration(from: number, to: number): string | null {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return null;

  const start = new Date(from);
  const end = new Date(to);
  const startDay = start.getUTCDate();
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12
    + end.getUTCMonth() - start.getUTCMonth();

  function anniversary(monthOffset: number) {
    const date = new Date(from);
    date.setUTCMonth(start.getUTCMonth() + monthOffset, 1);
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const monthLength = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month];
    date.setUTCDate(Math.min(startDay, monthLength));
    return date.getTime();
  }

  if (anniversary(months) > to) months--;
  const days = (to - anniversary(months)) / 86_400_000;
  const years = Math.floor(months / 12);
  const remainingMonths = months % 12;
  const parts = [
    years && `${years} year${years === 1 ? '' : 's'}`,
    remainingMonths && `${remainingMonths} month${remainingMonths === 1 ? '' : 's'}`,
    days && `${days} day${days === 1 ? '' : 's'}`,
  ];
  return parts.filter(Boolean).join(', ') || '0 days';
}
