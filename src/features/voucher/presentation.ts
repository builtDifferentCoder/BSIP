export const voucherStatuses = {
  pending: { label: 'Pending', tone: 'warn', message: 'Not paid yet. Pay the amount below and upload your receipt.' },
  unverified: { label: 'Unverified', tone: 'warn', message: 'Receipt received — waiting for verification.' },
  rejected: { label: 'Rejected', tone: 'no', message: 'Your application has been rejected.' },
  verified: { label: 'Verified', tone: 'ok', message: 'Payment verified.' },
} as const;

export function candidateRejectionReason(status: keyof typeof voucherStatuses, reason: string | null) {
  return status === 'rejected' ? reason : null;
}

export const voucherCopy = {
  title: 'FEE PAYMENT VOUCHER',
  candidate: 'Candidate',
  posts: 'Posts applied for',
  post: 'Post',
  fee: 'Fee',
  total: 'Total',
  deposit: 'Deposit to',
  instructions: 'Payment instructions',
} as const;

/** Shown after the payment instructions on every voucher copy and above the receipt upload form. */
export const voucherImportantNote = {
  heading: 'IMPORTANT NOTE:',
  points: [
    'Any attempt to submit or upload a fake, forged, altered, or previously used bank deposit slip / online payment receipt against the testing fee voucher shall result in rejection of the application and may lead to criminal and legal proceedings under applicable laws.',
    'All uploaded deposit slips / online payment receipts shall be subject to verification and confirmation directly from the concerned bank before final approval of the submitted applications.',
  ],
} as const;

export function voucherPostColumns<T>(posts: readonly T[]) {
  if (posts.length <= 9) return [posts];
  const midpoint = Math.ceil(posts.length / 2);
  return [posts.slice(0, midpoint), posts.slice(midpoint)];
}
