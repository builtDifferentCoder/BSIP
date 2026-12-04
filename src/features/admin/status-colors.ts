export const applicantStatuses = ['not_submitted', 'pending', 'unverified', 'verified', 'rejected'] as const;
export type ApplicantStatus = typeof applicantStatuses[number];

export const statusColors = {
  not_submitted: { label: 'Not submitted', color: '#9AA3B5', text: '#152641' },
  pending: { label: 'Pending', color: '#B58900', text: '#152641' },
  unverified: { label: 'Unverified', color: '#1F3B73', text: '#FFFFFF' },
  verified: { label: 'Verified', color: '#2E7D32', text: '#FFFFFF' },
  rejected: { label: 'Rejected', color: '#B3261E', text: '#FFFFFF' },
} satisfies Record<ApplicantStatus, { label: string; color: string; text: string }>;
