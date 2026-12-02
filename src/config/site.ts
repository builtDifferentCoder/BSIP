import { publicEnv } from '@/lib/env';

const numbers = new Intl.NumberFormat('en-PK');
const dates = new Intl.DateTimeFormat('en-PK', { dateStyle: 'long', timeZone: 'UTC' });

export function formatMoney(amount: number) {
  return `${publicEnv.NEXT_PUBLIC_CURRENCY_LABEL} ${numbers.format(amount)}`;
}

export const site = {
  url: publicEnv.NEXT_PUBLIC_APP_URL,
  name: publicEnv.NEXT_PUBLIC_APP_NAME,
  agencyName: publicEnv.NEXT_PUBLIC_AGENCY_NAME,
  agencyAddress: publicEnv.NEXT_PUBLIC_AGENCY_ADDRESS,
  organisation: publicEnv.NEXT_PUBLIC_CLIENT_ORG_NAME,
  organisationShort: publicEnv.NEXT_PUBLIC_CLIENT_ORG_SHORT,
  contactPhone: publicEnv.NEXT_PUBLIC_CONTACT_PHONE,
  contactWebsite: publicEnv.NEXT_PUBLIC_CONTACT_WEBSITE,
  recruitmentYear: publicEnv.NEXT_PUBLIC_RECRUITMENT_YEAR,
  postTypes: 18,
  seats: 34,
  feePerPost: publicEnv.NEXT_PUBLIC_FEE_PER_POST,
  feeLabel: formatMoney(publicEnv.NEXT_PUBLIC_FEE_PER_POST),
  closingDate: publicEnv.NEXT_PUBLIC_CLOSING_DATE,
  closingDateLabel: publicEnv.NEXT_PUBLIC_CLOSING_DATE
    ? dates.format(new Date(publicEnv.NEXT_PUBLIC_CLOSING_DATE))
    : 'To be announced',
  ageRangeLabel: `${publicEnv.NEXT_PUBLIC_AGE_MIN}–${publicEnv.NEXT_PUBLIC_AGE_MAX} years`,
  maxUploadMb: publicEnv.NEXT_PUBLIC_MAX_UPLOAD_MB,
  maxUploadBytes: Math.floor(publicEnv.NEXT_PUBLIC_MAX_UPLOAD_MB * 1024 * 1024),
  allowedUploadTypes: publicEnv.NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES,
  applicationsOpen: publicEnv.NEXT_PUBLIC_APPLICATIONS_OPEN,
  styleguideEnabled: publicEnv.NEXT_PUBLIC_ENABLE_STYLEGUIDE,
};
