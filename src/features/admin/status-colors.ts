export const applicantStatuses = ['not_submitted', 'pending', 'unverified', 'verified', 'rejected'] as const;
export type ApplicantStatus = typeof applicantStatuses[number];

export const statusColors = {
  not_submitted: { label: 'Not submitted', color: 'var(--status-not-submitted)', text: 'var(--on-gold)' },
  pending: { label: 'Pending', color: 'var(--brand-gold)', text: 'var(--on-gold)' },
  unverified: { label: 'Unverified', color: 'var(--status-unverified)', text: 'var(--surface)' },
  verified: { label: 'Verified', color: 'var(--brand-green-dark)', text: 'var(--surface)' },
  rejected: { label: 'Rejected', color: 'var(--sample-failure-border)', text: 'var(--surface)' },
} satisfies Record<ApplicantStatus, { label: string; color: string; text: string }>;
