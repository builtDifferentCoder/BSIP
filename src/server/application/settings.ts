import 'server-only';
import { loadVoucherEnv, publicEnv } from '@/lib/env';
import type { ApplicationConfig } from '@/features/application/config';
import type { BankSnapshot } from '../db/schema';

const portalCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function portalDate(value: Date) {
  return portalCalendar.format(value);
}

export function applicationSettings(now = new Date()): ApplicationConfig {
  return {
    today: portalDate(now), closingDate: publicEnv.NEXT_PUBLIC_CLOSING_DATE,
    ageMin: publicEnv.NEXT_PUBLIC_AGE_MIN, ageMax: publicEnv.NEXT_PUBLIC_AGE_MAX,
    feePerPost: publicEnv.NEXT_PUBLIC_FEE_PER_POST, recruitmentYear: publicEnv.NEXT_PUBLIC_RECRUITMENT_YEAR,
    documentsPdfMaxBytes: Math.floor(publicEnv.NEXT_PUBLIC_DOCUMENTS_PDF_MAX_MB * 1024 * 1024),
    maxUploadBytes: Math.floor(publicEnv.NEXT_PUBLIC_MAX_UPLOAD_MB * 1024 * 1024),
    allowedUploadTypes: publicEnv.NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES,
  };
}

export type VoucherSettings = { prefix: string; validDays: number; bank: BankSnapshot };

export function isDemoBank(bank: BankSnapshot) {
  return [bank.bankName, bank.accountTitle, bank.branch].some((value) => /\bdemo\b/i.test(value)) ||
    /^PK00DEMO/i.test(bank.iban) || /^0+$/.test(bank.accountNumber);
}

export function voucherSettings(): VoucherSettings {
  const env = loadVoucherEnv();
  const bank = {
    bankName: env.BANK_NAME, accountTitle: env.BANK_ACCOUNT_TITLE, accountNumber: env.BANK_ACCOUNT_NUMBER,
    iban: env.BANK_IBAN, branch: env.BANK_BRANCH, branchCode: env.BANK_BRANCH_CODE,
  };
  if (/^demo branch$/i.test(bank.branch) && !isDemoBank({ ...bank, branch: '' })) bank.branch = '';
  return { prefix: env.VOUCHER_PREFIX, validDays: env.VOUCHER_VALID_DAYS, bank };
}
