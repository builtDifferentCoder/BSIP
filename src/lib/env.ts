import { z } from 'zod';
import { testCentreProvinces } from '@/features/application/data/test-centres';

const text = z.string().trim().min(1);
const integer = z.coerce.number().int();
const boolean = z.stringbool({ truthy: ['true', '1'], falsy: ['false', '0'] });
const csv = text.transform((value) => [...new Set(value.split(',').map((item) => item.trim().toLowerCase()))]);
const postgresUrl = z.url({ protocol: /^postgres(ql)?$/ });
const localAppUrl = 'http://localhost:3000';
const agencyName = 'Noble Training and Assessment Services (NTAS)';
const footerCredit = `Developed by ${agencyName}`;
const contactWebsite = 'https://www.ntas.org.pk';

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url({ protocol: /^https?$/ }).default(localAppUrl),
  NEXT_PUBLIC_APP_NAME: text.default('Online Application Form'),
  NEXT_PUBLIC_AGENCY_NAME: text.transform((name) =>
    /^Explore Talent Testing & Exam Agency \(ETTA\)$/i.test(name) || /^Nobel Training and Assessment Services \(NTAS\)$/i.test(name) ? agencyName : name,
  ).default(agencyName),
  NEXT_PUBLIC_AGENCY_ADDRESS: text.default('Office 303, 3rd Floor, Sunrise Building, near COMSATS University, Park Road, Islamabad'),
  NEXT_PUBLIC_FOOTER_CREDIT: text.transform((credit) =>
    /^Developed by ETTA — Explore Talent Testing & Exam Agency \(Pvt\.\) Ltd\.$/i.test(credit) || /^Developed by Nobel Training and Assessment Services \(NTAS\)$/i.test(credit) ? footerCredit : credit,
  ).default(footerCredit),
  NEXT_PUBLIC_NOTICE_TITLE: z.string().trim().default(''),
  NEXT_PUBLIC_NOTICE_TEXT: z.string().trim().default(''),
  NEXT_PUBLIC_CLIENT_ORG_NAME: text.transform((name) => name.replace(/(Bureau of Aircraft Safety) and (Investigation)/gi, '$1 $2'))
    .default('Bureau of Aircraft Safety Investigation Pakistan'),
  NEXT_PUBLIC_CLIENT_ORG_SHORT: text.default('BASIP'),
  NEXT_PUBLIC_QUERIES_PHONE: text.default('+92-305-9889048'),
  NEXT_PUBLIC_CONTACT_PHONE: text.default('0305-9889048'),
  NEXT_PUBLIC_CONTACT_WEBSITE: z.httpUrl().transform((url) =>
    /^(?:www\.)?ettapk\.com\.?$/i.test(new URL(url).hostname) ? contactWebsite : url,
  ).default(contactWebsite),
  NEXT_PUBLIC_RECRUITMENT_YEAR: integer.min(1980).max(9999).default(2026),
  NEXT_PUBLIC_FEE_PER_POST: integer.nonnegative().default(1500),
  NEXT_PUBLIC_CURRENCY_LABEL: text.default('Rs.'),
  NEXT_PUBLIC_CLOSING_DATE: z.union([z.iso.date(), z.literal('')]).default('2026-12-24'),
  NEXT_PUBLIC_BASIP_ADVERTISEMENT_URL: z.url({ protocol: /^https?$/ }).default('https://basip.gov.pk/page/basip-non-gazetted-advertisement'),
  NEXT_PUBLIC_ADVERTISEMENT_PATH: text.regex(/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.pdf$/i).default('/downloads/basip-advertisement.pdf'),
  NEXT_PUBLIC_USER_GUIDE_PATH: text.regex(/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.pdf$/i).default('/downloads/basip-advertisement.pdf'),
  NEXT_PUBLIC_AGE_MIN: integer.nonnegative().default(18),
  NEXT_PUBLIC_AGE_MAX: integer.nonnegative().default(25),
  NEXT_PUBLIC_DOCUMENTS_PDF_MAX_MB: z.coerce.number().positive().default(10),
  NEXT_PUBLIC_MAX_UPLOAD_MB: z.coerce.number().positive().default(5),
  NEXT_PUBLIC_IMAGE_MAX_PX_PHOTO: integer.positive().default(800),
  NEXT_PUBLIC_IMAGE_MAX_PX_DOC: integer.positive().default(2000),
  NEXT_PUBLIC_IMAGE_TARGET_KB: integer.positive().default(500),
  NEXT_PUBLIC_LOCAL_BACKUP_DEBOUNCE_MS: integer.nonnegative().default(500),
  NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES: z.preprocess((value) => value ?? '.jpg,.jpeg,.png,.pdf', csv.pipe(z.array(z.string().regex(/^\.[a-z0-9]+$/)).min(1))),
  NEXT_PUBLIC_VOUCHER_PREFIX: text.transform((prefix) => prefix === '1BILL-ETTA-' ? '1BILL-NTAS-' : prefix).default('1BILL-NTAS-'),
  NEXT_PUBLIC_APPLICATION_PREFIX: text.default('BASIP-2026-'),
  NEXT_PUBLIC_PAYMENT_METHODS: z.preprocess((value) => value ?? '1bill,jazzcash', csv.pipe(z.array(z.enum(['1bill', 'jazzcash'])).min(1))),
  NEXT_PUBLIC_TEST_CENTRE_PROVINCES: text.transform((value) =>
    [...new Set(value.split(',').map((item) => item.trim()))],
  ).pipe(z.array(z.enum(testCentreProvinces)).min(1)).prefault('Punjab,Khyber Pakhtunkhwa,Sindh,Balochistan,Islamabad (ICT)'),
  NEXT_PUBLIC_APPLICATIONS_OPEN: boolean.default(true),
  NEXT_PUBLIC_USE_MOCK_API: boolean.default(true),
  NEXT_PUBLIC_ENABLE_STYLEGUIDE: boolean.default(false),
}).refine((env) => env.NEXT_PUBLIC_AGE_MAX >= env.NEXT_PUBLIC_AGE_MIN, {
  path: ['NEXT_PUBLIC_AGE_MAX'],
  message: 'Must be greater than or equal to NEXT_PUBLIC_AGE_MIN',
});

function readEnv<T extends z.ZodType>(schema: T, values: Record<string, string | undefined>, scope: string): z.output<T> {
  const result = schema.safeParse(values);
  if (!result.success) {
    const details = result.error.issues.map((issue) => {
      const key = String(issue.path[0]);
      const missing = values[key] === undefined;
      return `- ${key}: ${missing && issue.code === 'invalid_type' ? 'Required' : issue.message}`;
    });
    throw new Error(`Invalid ${scope} configuration:\n${details.join('\n')}`);
  }
  return result.data;
}

function configuredAppUrl() {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  const environment = process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.VERCEL_ENV;
  const productionDomain = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (environment !== 'production' || !productionDomain) return configured;

  const url = configured ?? localAppUrl;
  if (!URL.canParse(url) || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) return configured;
  // Vercel supplies this domain independently of the incoming request.
  return 'https://' + productionDomain;
}

// Keep each access explicit so Next.js replaces it in the browser build.
export const publicEnv = readEnv(publicEnvSchema, {
  NEXT_PUBLIC_APP_URL: configuredAppUrl(),
  NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  NEXT_PUBLIC_AGENCY_NAME: process.env.NEXT_PUBLIC_AGENCY_NAME,
  NEXT_PUBLIC_AGENCY_ADDRESS: process.env.NEXT_PUBLIC_AGENCY_ADDRESS,
  NEXT_PUBLIC_FOOTER_CREDIT: process.env.NEXT_PUBLIC_FOOTER_CREDIT,
  NEXT_PUBLIC_NOTICE_TITLE: process.env.NEXT_PUBLIC_NOTICE_TITLE,
  NEXT_PUBLIC_NOTICE_TEXT: process.env.NEXT_PUBLIC_NOTICE_TEXT,
  NEXT_PUBLIC_CLIENT_ORG_NAME: process.env.NEXT_PUBLIC_CLIENT_ORG_NAME,
  NEXT_PUBLIC_CLIENT_ORG_SHORT: process.env.NEXT_PUBLIC_CLIENT_ORG_SHORT,
  NEXT_PUBLIC_QUERIES_PHONE: process.env.NEXT_PUBLIC_QUERIES_PHONE,
  NEXT_PUBLIC_CONTACT_PHONE: process.env.NEXT_PUBLIC_CONTACT_PHONE,
  NEXT_PUBLIC_CONTACT_WEBSITE: process.env.NEXT_PUBLIC_CONTACT_WEBSITE,
  NEXT_PUBLIC_RECRUITMENT_YEAR: process.env.NEXT_PUBLIC_RECRUITMENT_YEAR,
  NEXT_PUBLIC_FEE_PER_POST: process.env.NEXT_PUBLIC_FEE_PER_POST,
  NEXT_PUBLIC_CURRENCY_LABEL: process.env.NEXT_PUBLIC_CURRENCY_LABEL,
  NEXT_PUBLIC_CLOSING_DATE: process.env.NEXT_PUBLIC_CLOSING_DATE,
  NEXT_PUBLIC_BASIP_ADVERTISEMENT_URL: process.env.NEXT_PUBLIC_BASIP_ADVERTISEMENT_URL,
  NEXT_PUBLIC_ADVERTISEMENT_PATH: process.env.NEXT_PUBLIC_ADVERTISEMENT_PATH,
  NEXT_PUBLIC_USER_GUIDE_PATH: process.env.NEXT_PUBLIC_USER_GUIDE_PATH,
  NEXT_PUBLIC_AGE_MIN: process.env.NEXT_PUBLIC_AGE_MIN,
  NEXT_PUBLIC_AGE_MAX: process.env.NEXT_PUBLIC_AGE_MAX,
  NEXT_PUBLIC_DOCUMENTS_PDF_MAX_MB: process.env.NEXT_PUBLIC_DOCUMENTS_PDF_MAX_MB,
  NEXT_PUBLIC_MAX_UPLOAD_MB: process.env.NEXT_PUBLIC_MAX_UPLOAD_MB,
  NEXT_PUBLIC_IMAGE_MAX_PX_PHOTO: process.env.NEXT_PUBLIC_IMAGE_MAX_PX_PHOTO,
  NEXT_PUBLIC_IMAGE_MAX_PX_DOC: process.env.NEXT_PUBLIC_IMAGE_MAX_PX_DOC,
  NEXT_PUBLIC_IMAGE_TARGET_KB: process.env.NEXT_PUBLIC_IMAGE_TARGET_KB,
  NEXT_PUBLIC_LOCAL_BACKUP_DEBOUNCE_MS: process.env.NEXT_PUBLIC_LOCAL_BACKUP_DEBOUNCE_MS,
  NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES: process.env.NEXT_PUBLIC_ALLOWED_UPLOAD_TYPES,
  NEXT_PUBLIC_VOUCHER_PREFIX: process.env.NEXT_PUBLIC_VOUCHER_PREFIX,
  NEXT_PUBLIC_APPLICATION_PREFIX: process.env.NEXT_PUBLIC_APPLICATION_PREFIX,
  NEXT_PUBLIC_PAYMENT_METHODS: process.env.NEXT_PUBLIC_PAYMENT_METHODS,
  NEXT_PUBLIC_TEST_CENTRE_PROVINCES: process.env.NEXT_PUBLIC_TEST_CENTRE_PROVINCES || undefined,
  NEXT_PUBLIC_APPLICATIONS_OPEN: process.env.NEXT_PUBLIC_APPLICATIONS_OPEN,
  NEXT_PUBLIC_USE_MOCK_API: process.env.NEXT_PUBLIC_USE_MOCK_API,
  NEXT_PUBLIC_ENABLE_STYLEGUIDE: process.env.NEXT_PUBLIC_ENABLE_STYLEGUIDE,
}, 'public');

export function loadResourceMaterialEnv() {
  const url = z.url({ protocol: /^https$/ }).optional();
  return readEnv(z.object({
    RESOURCE_MATERIAL_TECHNICAL_URL: url,
    RESOURCE_MATERIAL_NONTECHNICAL_URL: url,
  }), {
    RESOURCE_MATERIAL_TECHNICAL_URL: process.env.RESOURCE_MATERIAL_TECHNICAL_URL?.trim() || undefined,
    RESOURCE_MATERIAL_NONTECHNICAL_URL: process.env.RESOURCE_MATERIAL_NONTECHNICAL_URL?.trim() || undefined,
  }, 'resource material');
}

export function isDevelopment() {
  return process.env.NODE_ENV === 'development';
}

function databaseValues() {
  return {
    DATABASE_URL: process.env.DATABASE_URL?.trim() || undefined,
    DATABASE_URL_UNPOOLED: process.env.DATABASE_URL_UNPOOLED?.trim() || undefined,
    DATABASE_URL_TEST: process.env.DATABASE_URL_TEST?.trim() || undefined,
  };
}

export function loadDatabaseEnv() {
  return readEnv(z.object({
    DATABASE_URL: postgresUrl.optional(),
    DATABASE_URL_UNPOOLED: postgresUrl.optional(),
    DATABASE_URL_TEST: postgresUrl.optional(),
  }), databaseValues(), 'database');
}

export function requireDatabaseUrl(key: keyof ReturnType<typeof loadDatabaseEnv>) {
  const settings = loadDatabaseEnv();
  const url = settings[key];
  if (!url) throw new Error(`Set ${key} before running this database command.`);
  if (key === 'DATABASE_URL_TEST') {
    const target = (value: string) => {
      const parsed = new URL(value);
      return parsed.hostname.toLowerCase().replace(/-pooler(?=\.)/, '');
    };
    if (process.env.BASIP_ALLOW_SHARED_TEST_DATABASE !== 'true' &&
        [settings.DATABASE_URL, settings.DATABASE_URL_UNPOOLED].some((other) => other && target(other) === target(url))) {
      throw new Error('DATABASE_URL_TEST must point to a separate test branch.');
    }
  }
  return url;
}

export function cacheDatabaseInDevelopment() {
  return process.env.NODE_ENV === 'development';
}

export function loadR2Env() {
  return readEnv(z.object({
    R2_ACCOUNT_ID: text.regex(/^[a-f0-9]{32}$/i),
    R2_ACCESS_KEY_ID: text,
    R2_SECRET_ACCESS_KEY: text,
    R2_BUCKET: text,
    R2_KEY_PREFIX: text.regex(/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/).default('basip'),
    R2_UPLOAD_URL_TTL_SECONDS: integer.positive().max(604800).default(300),
    R2_SIGNED_URL_TTL_SECONDS: integer.positive().max(604800).default(600),
  }), {
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID || undefined,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID || undefined,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY || undefined,
    R2_BUCKET: process.env.R2_BUCKET || undefined,
    R2_KEY_PREFIX: process.env.R2_KEY_PREFIX || undefined,
    R2_UPLOAD_URL_TTL_SECONDS: process.env.R2_UPLOAD_URL_TTL_SECONDS || undefined,
    R2_SIGNED_URL_TTL_SECONDS: process.env.R2_SIGNED_URL_TTL_SECONDS || undefined,
  }, 'R2 storage');
}

export function loadVoucherEnv() {
  return readEnv(z.object({
    VOUCHER_PREFIX: text.default('BASIP-VCH-'),
    VOUCHER_VALID_DAYS: integer.positive().default(14),
    BANK_NAME: text, BANK_ACCOUNT_TITLE: text, BANK_ACCOUNT_NUMBER: text,
    BANK_IBAN: text, BANK_BRANCH: z.string().trim().default(''), BANK_BRANCH_CODE: text,
  }), {
    VOUCHER_PREFIX: process.env.VOUCHER_PREFIX || undefined,
    VOUCHER_VALID_DAYS: process.env.VOUCHER_VALID_DAYS || undefined,
    BANK_NAME: process.env.BANK_NAME || undefined,
    BANK_ACCOUNT_TITLE: process.env.BANK_ACCOUNT_TITLE || undefined,
    BANK_ACCOUNT_NUMBER: process.env.BANK_ACCOUNT_NUMBER || undefined,
    BANK_IBAN: process.env.BANK_IBAN || undefined,
    BANK_BRANCH: process.env.BANK_BRANCH || undefined,
    BANK_BRANCH_CODE: process.env.BANK_BRANCH_CODE || undefined,
  }, 'voucher');
}
export function loadPasswordResetEnv() {
  return readEnv(z.object({
    PASSWORD_RESET_TOKEN_TTL_MINUTES: integer.positive().default(10),
    PASSWORD_RESET_MAX_PER_CNIC: integer.positive().default(5),
    PASSWORD_RESET_MAX_PER_IP: integer.positive().default(20),
    PASSWORD_RESET_WINDOW_MINUTES: integer.positive().default(60),
    PASSWORD_RESET_COOKIE_NAME: text.regex(/^[A-Za-z0-9_-]+$/).default('basip_reset'),
  }), {
    PASSWORD_RESET_TOKEN_TTL_MINUTES: process.env.PASSWORD_RESET_TOKEN_TTL_MINUTES || undefined,
    PASSWORD_RESET_MAX_PER_CNIC: process.env.PASSWORD_RESET_MAX_PER_CNIC || undefined,
    PASSWORD_RESET_MAX_PER_IP: process.env.PASSWORD_RESET_MAX_PER_IP || undefined,
    PASSWORD_RESET_WINDOW_MINUTES: process.env.PASSWORD_RESET_WINDOW_MINUTES || undefined,
    PASSWORD_RESET_COOKIE_NAME: process.env.PASSWORD_RESET_COOKIE_NAME || undefined,
  }, 'password reset');
}

export function authCookieName() {
  return readEnv(z.object({ AUTH_COOKIE_NAME: text.regex(/^[A-Za-z0-9_-]+$/).default('basip_session') }), {
    AUTH_COOKIE_NAME: process.env.AUTH_COOKIE_NAME || undefined,
  }, 'session cookie').AUTH_COOKIE_NAME;
}

export function secureAuthCookie() {
  return process.env.NODE_ENV === 'production';
}

export function isVercelRuntime() {
  return process.env.VERCEL === '1';
}

export function authTestPort() {
  return readEnv(z.object({ BASIP_AUTH_TEST_PORT: integer.min(1024).max(65535).default(3000) }), {
    BASIP_AUTH_TEST_PORT: process.env.BASIP_AUTH_TEST_PORT || undefined,
  }, 'auth tests').BASIP_AUTH_TEST_PORT;
}

function duration(defaultValue: string) {
  return z.string().regex(/^[1-9][0-9]*[smhdw]$/).default(defaultValue).transform((value) => {
    const units: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86_400, w: 604_800 };
    return Number(value.slice(0, -1)) * units[value.slice(-1)];
  }).pipe(z.number().int().positive());
}

export function loadAuthEnv() {
  return readEnv(z.object({
    JWT_SECRET: z.string().min(32),
    JWT_EXPIRES_IN: duration('7d'),
    BCRYPT_ROUNDS: integer.min(4).max(31).default(12),
    LOGIN_MAX_ATTEMPTS: integer.positive().default(5),
    LOGIN_WINDOW_MINUTES: integer.positive().default(15),
  }), {
    JWT_SECRET: process.env.JWT_SECRET || undefined,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || undefined,
    BCRYPT_ROUNDS: process.env.BCRYPT_ROUNDS || undefined,
    LOGIN_MAX_ATTEMPTS: process.env.LOGIN_MAX_ATTEMPTS || undefined,
    LOGIN_WINDOW_MINUTES: process.env.LOGIN_WINDOW_MINUTES || undefined,
  }, 'authentication');
}

export function adminCookieName() {
  const name = readEnv(z.object({
    ADMIN_COOKIE_NAME: text.regex(/^[A-Za-z0-9_-]+$/).default('basip_admin'),
  }), { ADMIN_COOKIE_NAME: process.env.ADMIN_COOKIE_NAME || undefined }, 'admin session cookie').ADMIN_COOKIE_NAME;
  if (name === authCookieName()) throw new Error('Admin and candidate cookie names must differ.');
  return name;
}

export function loadAdminAuthEnv() {
  return readEnv(z.object({
    ADMIN_JWT_SECRET: z.string().min(32)
      .refine((value) => value !== process.env.JWT_SECRET, 'Must differ from JWT_SECRET.'),
    ADMIN_JWT_EXPIRES_IN: duration('8h'),
    BCRYPT_ROUNDS: integer.min(4).max(31).default(12),
    LOGIN_MAX_ATTEMPTS: integer.positive().default(5),
    LOGIN_WINDOW_MINUTES: integer.positive().default(15),
  }), {
    ADMIN_JWT_SECRET: process.env.ADMIN_JWT_SECRET || undefined,
    ADMIN_JWT_EXPIRES_IN: process.env.ADMIN_JWT_EXPIRES_IN || undefined,
    BCRYPT_ROUNDS: process.env.BCRYPT_ROUNDS || undefined,
    LOGIN_MAX_ATTEMPTS: process.env.LOGIN_MAX_ATTEMPTS || undefined,
    LOGIN_WINDOW_MINUTES: process.env.LOGIN_WINDOW_MINUTES || undefined,
  }, 'admin authentication');
}

export const developmentAdminPassword = 'superadmin';

export function isProductionDeployment() {
  return process.env.VERCEL_ENV === 'production';
}

export function loadAdminSeedEnv() {
  return readEnv(z.object({
    ADMIN_SEED_EMAIL: z.string().trim().toLowerCase().max(254).pipe(z.email()),
    ADMIN_SEED_NAME: text.max(120),
    ADMIN_SEED_PASSWORD: z.string().min(8)
      .refine((password) => new TextEncoder().encode(password).length <= 72, 'Use at most 72 bytes.'),
    BCRYPT_ROUNDS: integer.min(4).max(31).default(12),
  }), {
    ADMIN_SEED_EMAIL: process.env.ADMIN_SEED_EMAIL || undefined,
    ADMIN_SEED_NAME: process.env.ADMIN_SEED_NAME || undefined,
    ADMIN_SEED_PASSWORD: process.env.ADMIN_SEED_PASSWORD || undefined,
    BCRYPT_ROUNDS: process.env.BCRYPT_ROUNDS || undefined,
  }, 'admin seed');
}

// The guarded env.server entry point is the only caller.
export function loadServerEnv() {
  if (typeof window !== 'undefined') throw new Error('Server configuration is only available on the server.');

  const requiredServerEnvSchema = z.object({
    DATABASE_URL: postgresUrl,
    DATABASE_URL_UNPOOLED: postgresUrl,
    DATABASE_URL_TEST: postgresUrl.optional(),
    JWT_SECRET: z.string().min(32),
    JWT_EXPIRES_IN: text.regex(/^\d+[smhdw]$/).default('7d'),
    AUTH_COOKIE_NAME: text.default('basip_session'),
    BCRYPT_ROUNDS: integer.min(4).max(31).default(12),
    ADMIN_SEED_EMAIL: z.email().optional(),
    ADMIN_SEED_PASSWORD: z.string().min(8).optional(),
  });

  const mockServerEnvSchema = requiredServerEnvSchema.partial({
    DATABASE_URL: true,
    DATABASE_URL_UNPOOLED: true,
    JWT_SECRET: true,
  });

  const values = {
    ...databaseValues(),
    JWT_SECRET: process.env.JWT_SECRET || undefined,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || undefined,
    AUTH_COOKIE_NAME: process.env.AUTH_COOKIE_NAME || undefined,
    BCRYPT_ROUNDS: process.env.BCRYPT_ROUNDS || undefined,
    ADMIN_SEED_EMAIL: process.env.ADMIN_SEED_EMAIL || undefined,
    ADMIN_SEED_PASSWORD: process.env.ADMIN_SEED_PASSWORD || undefined,
  };
  const schema = publicEnv.NEXT_PUBLIC_USE_MOCK_API ? mockServerEnvSchema : requiredServerEnvSchema;
  return readEnv(schema, values, 'server');
}

export function loadAppTimezone() {
  return readEnv(z.object({
    APP_TIMEZONE: text.default('Asia/Karachi').refine((zone) => {
      try {
        new Intl.DateTimeFormat('en-PK', { timeZone: zone });
        return !/^[+-]/.test(zone);
      } catch {
        return false;
      }
    }, 'Use an IANA time zone such as Asia/Karachi.'),
  }), { APP_TIMEZONE: process.env.APP_TIMEZONE || undefined }, 'application time zone').APP_TIMEZONE;
}

export function adminIsolatedFixturesEnabled() {
  return process.env.BASIP_ADMIN_E2E_ISOLATED === 'true' && !isProductionDeployment() && !secureAuthCookie();
}
