import 'server-only';
import { formatMoney, site } from '@/config/site';
import { postFor } from '@/features/application/data/posts';
import { amountInWords } from '@/features/application/logic/amount-in-words';
import { voucherStatuses } from '@/features/voucher/presentation';
import type { Voucher } from '../db/schema';

export type VoucherCandidate = {
  id: string;
  fullName: string | null;
  fatherName: string | null;
  cnic: string | null;
  mobile: string | null;
};

const dateLabel = new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeZone: 'Asia/Karachi' });
const timestamp = new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' });

export function formatPortalDate(date: string | Date) {
  return dateLabel.format(typeof date === 'string' ? new Date(date + 'T00:00:00Z') : date);
}

export function formatPortalTimestamp(date: Date) {
  return timestamp.format(date);
}

export function formatCnic(cnic: string | null) {
  if (!cnic) return '';
  return cnic.trim().replace(/^(\d{5})(\d{7})(\d)$/, '$1-$2-$3');
}

function field(label: string, value: string | null) {
  return { label, value: value?.trim().replace(/\s+/g, ' ') || '' };
}

type VoucherSnapshot = Pick<Voucher, 'bankSnapshot' | 'amount' | 'voucherNo' | 'status' |
  'issuedAt' | 'dueDate' | 'posts' | 'feePerPost'>;

export function buildVoucherView(voucher: VoucherSnapshot, candidate: VoucherCandidate, generatedAt = new Date()) {
  const bank = voucher.bankSnapshot;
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
    posts: voucher.posts.map((key) => ({ key, label: postFor(key).label, fee: formatMoney(voucher.feePerPost) })),
    total,
    amountInWords: amountInWords(voucher.amount),
    bank: [
      field('Bank name', bank.bankName),
      field('Account title', bank.accountTitle),
      field('Account no.', bank.accountNumber),
      field('IBAN', bank.iban),
      field('Branch', bank.branch),
      field('Branch code', bank.branchCode),
    ],
    instructions: [
      'Pay the exact total of ' + total + '. Write the Voucher ID in the deposit slip or payment remarks.',
      'Keep the receipt and upload it on ' + new URL(site.url).host + '. The fee is non-refundable.',
    ],
    demoBank: [bank.bankName, bank.accountTitle, bank.branch].some((value) => /\bdemo\b/i.test(value)) ||
      /^PK00DEMO/i.test(bank.iban) || /^0+$/.test(bank.accountNumber),
    generatedAt: formatPortalTimestamp(generatedAt),
  };
}

export type VoucherView = ReturnType<typeof buildVoucherView>;
export type VoucherField = VoucherView['details'][number];
