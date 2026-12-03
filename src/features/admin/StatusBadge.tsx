import { statusColors, type ApplicantStatus } from './status-colors';

export function StatusBadge({ status }: { status: ApplicantStatus }) {
  const { label, color, text } = statusColors[status];
  return <span className="admin-status" style={{ backgroundColor: color, color: text }}>{label}</span>;
}
