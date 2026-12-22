import { formatCnic } from '@/features/application/schema/cnic';
import 'server-only';
import { formatMoney, site } from '@/config/site';
import { postLabel } from '@/features/application/data/post-streams';
import { postFor, type PostKey } from '@/features/application/data/posts';
import { legacyFeeBreakdown } from '@/features/application/logic/derive';
import { amountInWords } from '@/features/application/logic/amount-in-words';
import { voucherImportantNote, voucherStatuses } from '@/features/voucher/presentation';
import { isDemoBank, voucherSettings } from '../application/settings';
import type { Voucher } from '../db/schema';

export type VoucherCandidate = {
  id: string;
  fullName: string | null;
  fatherName: string | null;
  cnic: string | null;
  mobile: string | null;
  postLicenceStreams?: unknown;
};

const calendarDate = new Intl.DateTimeFormat('en-US', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' });
const timestamp = new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' });

/** Formats a stored calendar date or a timestamp as its Asia/Karachi date, for example 24-Dec-2026. */
export function formatPortalDate(date: string | Date) {
  const parts = calendarDate.formatToParts(typeof date === 'string' ? new Date(date + 'T00:00:00+05:00') : date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value;
  return [part('day'), part('month'), part('year')].join('-');
}

export function formatPortalTimestamp(date: Date) {
  return timestamp.format(date);
}


function field(label: string, value: string | null) {
  return { label, value: value?.trim().replace(/\s+/g, ' ') || '' };
}

type VoucherSnapshot = Pick<Voucher, 'bankSnapshot' | 'amount' | 'voucherNo' | 'status' |
  'issuedAt' | 'dueDate' | 'posts' | 'feePerPost'>;

function paymentBank({ status, bankSnapshot }: VoucherSnapshot) {
  if (status !== 'pending' || !/^PK00DEMO/i.test(bankSnapshot.iban) || !/^0+$/.test(bankSnapshot.accountNumber)) {
    return bankSnapshot;
  }
  try {
    const { bank } = voucherSettings();
    if (!isDemoBank(bank)) return bank;
  } catch {
    // A missing or invalid configuration cannot replace the issued instructions.
  }
  return bankSnapshot;
}

/** Fee lines grouped by licence category; vouchers issued under the old per-post rule keep per-post lines. */
function voucherLines(voucher: VoucherSnapshot, streams: unknown) {
  const lines = legacyFeeBreakdown(voucher.posts as PostKey[], voucher.feePerPost, streams);
  if (lines.reduce((sum, line) => sum + line.amount, 0) !== voucher.amount) {
    return voucher.posts.map((key) => ({ key, label: postLabel(key as PostKey, streams), fee: formatMoney(voucher.feePerPost) }));
  }
  return lines.map((line) => ({
    key: line.key.startsWith('post:') ? line.posts[0] : line.key,
    label: line.key.startsWith('category:') ? line.label + ': ' + line.posts.map((key) => postFor(key).label).join('; ') : postLabel(line.posts[0], streams),
    fee: formatMoney(line.amount),
  }));
}

export function buildVoucherView(voucher: VoucherSnapshot, candidate: VoucherCandidate, generatedAt = new Date()) {
  const bank = paymentBank(voucher);
  const { feeCategories } = voucher.bankSnapshot;
  const total = formatMoney(voucher.amount);
  return {
    agency: site.agencyName,
    organisation: site.organisation,
    screeningTest: 'Screening Test ' + site.recruitmentYear,
    voucherNo: voucher.voucherNo,
    status: voucher.status,
    details: [
      field('Issued on', formatPortalDate(voucher.issuedAt)),
      field('Due date', formatPortalDate(voucher.dueDate)),
      field('Status', voucherStatuses[voucher.status].label),
    ],
    candidate: [
      field('Name', candidate.fullName),
      field('Father / husband name', candidate.fatherName),
      field('CNIC', formatCnic(candidate.cnic)),
      field('Mobile', candidate.mobile),
      field('Application reference', site.applicationPrefix + candidate.id.toUpperCase()),
    ],
    feeByCategory: !!feeCategories,
    selectedPosts: feeCategories ? voucher.posts.map((key) => postLabel(key, candidate.postLicenceStreams)) : [],
    posts: feeCategories?.map((category) => ({ key: category, label: category, fee: formatMoney(voucher.feePerPost) })) ?? voucherLines(voucher, candidate.postLicenceStreams),
    total,
    amountInWords: amountInWords(voucher.amount),
    bank: [
      field('Bank name', bank.bankName),
      field('Account title', bank.accountTitle),
      field('Account no.', bank.accountNumber),
      field('IBAN', bank.iban),
      field('Branch', bank.branch),
      field('Branch code', bank.branchCode),
    ].filter(({ value }) => value.length > 0),
    instructions: [
      'Pay the exact total of ' + total + '. Write the Voucher ID in the deposit slip or payment remarks.',
      'Keep the receipt and upload it on ' + new URL(site.url).host + '. The fee is non-refundable.',
    ],
    importantNote: voucherImportantNote,
    demoBank: isDemoBank(bank),
    generatedAt: formatPortalTimestamp(generatedAt),
  };
}

export type VoucherView = ReturnType<typeof buildVoucherView>;
export type VoucherField = VoucherView['details'][number];
