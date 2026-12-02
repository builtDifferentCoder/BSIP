type Duration = { years?: number; months?: number };
type Organisation = { aircraft?: readonly Duration[] };
type Job = { from?: number; to?: number; years?: number };

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

export function yearsFromRange(from?: number, to?: number) {
  return from !== undefined && to !== undefined && to >= from ? to - from : undefined;
}

export function percentage(obtained?: number, total?: number) {
  if (obtained === undefined || total === undefined || obtained <= 0 || total <= 0) return undefined;
  return oneDecimal(obtained / total * 100);
}

export function totalTechnicalExperience(orgs: readonly Organisation[] = []) {
  return oneDecimal(orgs.flatMap((org) => org.aircraft ?? []).reduce((total, row) =>
    total + (row.years ?? 0) + (row.months ?? 0) / 12, 0));
}

export function totalInvestigationExperience(rows: readonly Duration[] = []) {
  return oneDecimal(rows.reduce((total, row) => total + (row.years ?? 0), 0));
}

export function totalExperience(jobs: readonly Job[] = []) {
  return oneDecimal(jobs.reduce((total, row) =>
    total + Math.max(0, yearsFromRange(row.from, row.to) ?? row.years ?? 0), 0));
}
