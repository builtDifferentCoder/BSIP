import type { EligibilityConfig } from '../config';

export function ageParts(dob: string | undefined, config: Pick<EligibilityConfig, 'today' | 'closingDate'>) {
  if (!dob) return null;
  const start = new Date(`${dob}T00:00:00Z`);
  const reference = new Date(`${config.closingDate || config.today}T00:00:00Z`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(reference.getTime())) return null;

  let years = reference.getUTCFullYear() - start.getUTCFullYear();
  let months = reference.getUTCMonth() - start.getUTCMonth();
  let days = reference.getUTCDate() - start.getUTCDate();
  if (days < 0) {
    months--;
    const previousMonthEnd = new Date(reference);
    previousMonthEnd.setUTCDate(0);
    days += previousMonthEnd.getUTCDate();
  }
  if (months < 0) {
    years--;
    months += 12;
  }
  return { years, months, days };
}

export function ageText(age: NonNullable<ReturnType<typeof ageParts>>) {
  return `${age.years} years, ${age.months} months, ${age.days} days`;
}
