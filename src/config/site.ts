import { publicEnv } from '@/lib/env';

const numbers = new Intl.NumberFormat('en-PK');
const dates = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function formatMoney(amount: number) {
  return `${publicEnv.NEXT_PUBLIC_CURRENCY_LABEL} ${numbers.format(amount)}`;
}

export function formatClosingDate(date: string) {
  return date ? dates.format(new Date(date + 'T00:00:00Z')) : 'To be announced';
}

export const site = {
  url: publicEnv.NEXT_PUBLIC_APP_URL,
  name: publicEnv.NEXT_PUBLIC_APP_NAME,
  agencyName: publicEnv.NEXT_PUBLIC_AGENCY_NAME,
  agencyAddress: publicEnv.NEXT_PUBLIC_AGENCY_ADDRESS,
  footerCredit: publicEnv.NEXT_PUBLIC_FOOTER_CREDIT,
  noticeTitle: publicEnv.NEXT_PUBLIC_NOTICE_TITLE,
  noticeText: publicEnv.NEXT_PUBLIC_NOTICE_TEXT,
  organisation: publicEnv.NEXT_PUBLIC_CLIENT_ORG_NAME,
  organisationShort: publicEnv.NEXT_PUBLIC_CLIENT_ORG_SHORT,
  logos: {
    agency: { src: '/logos/ntas-logo.webp', width: 192, height: 192, alt: 'NTAS logo' },
    basip: { src: '/logos/basip-logo.webp', width: 240, height: 160, alt: 'BASIP logo' },
    pakistan: { src: '/logos/pakistan-emblem.webp', width: 107, height: 160, alt: 'Government of Pakistan emblem' },
  },
  mandatoryFields: 'Mandatory Fields',
  ageRelaxation: 'Maximum age limit as prescribed under the Recruitment Rules shall be relaxed in pursuance of initial Appointment to Civil Posts (Relaxation of Upper Age Limit) Rules, 1993 (as amended from time to time).',
  queriesPhone: publicEnv.NEXT_PUBLIC_QUERIES_PHONE,
  contactPhone: publicEnv.NEXT_PUBLIC_CONTACT_PHONE,
  contactWebsite: publicEnv.NEXT_PUBLIC_CONTACT_WEBSITE,
  websiteLabel: new URL(publicEnv.NEXT_PUBLIC_CONTACT_WEBSITE).hostname,
  recruitmentYear: publicEnv.NEXT_PUBLIC_RECRUITMENT_YEAR,
  postTypes: 18,
  seats: 34,
  postRange: 'BPS-15 or below',
  feePerPost: publicEnv.NEXT_PUBLIC_FEE_PER_POST,
  feeLabel: formatMoney(publicEnv.NEXT_PUBLIC_FEE_PER_POST),
  closingDate: publicEnv.NEXT_PUBLIC_CLOSING_DATE,
  closingDateLabel: formatClosingDate(publicEnv.NEXT_PUBLIC_CLOSING_DATE),
  basipAdvertisementUrl: publicEnv.NEXT_PUBLIC_BASIP_ADVERTISEMENT_URL,
  advertisementPath: publicEnv.NEXT_PUBLIC_ADVERTISEMENT_PATH,
  userGuidePath: publicEnv.NEXT_PUBLIC_USER_GUIDE_PATH,
  ageRangeLabel: `${publicEnv.NEXT_PUBLIC_AGE_MIN}–${publicEnv.NEXT_PUBLIC_AGE_MAX} years`,
  documentsPdfMaxMb: publicEnv.NEXT_PUBLIC_DOCUMENTS_PDF_MAX_MB,
  maxUploadMb: publicEnv.NEXT_PUBLIC_MAX_UPLOAD_MB,
  maxUploadBytes: Math.floor(publicEnv.NEXT_PUBLIC_MAX_UPLOAD_MB * 1024 * 1024),
  allowedUploadTypes: publicEnv.NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES,
  currencyLabel: publicEnv.NEXT_PUBLIC_CURRENCY_LABEL,
  minimumAge: publicEnv.NEXT_PUBLIC_AGE_MIN,
  maximumAge: publicEnv.NEXT_PUBLIC_AGE_MAX,
  paymentMethods: publicEnv.NEXT_PUBLIC_PAYMENT_METHODS,
  voucherPrefix: publicEnv.NEXT_PUBLIC_VOUCHER_PREFIX,
  applicationPrefix: publicEnv.NEXT_PUBLIC_APPLICATION_PREFIX,
  applicationsOpen: publicEnv.NEXT_PUBLIC_APPLICATIONS_OPEN,
  styleguideEnabled: publicEnv.NEXT_PUBLIC_ENABLE_STYLEGUIDE,
};
