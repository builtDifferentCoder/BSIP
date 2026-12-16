import { sql } from 'drizzle-orm';
import {
  bigint, boolean, char, check, date, index, integer, jsonb, pgEnum, pgSequence, pgTable,
  text, timestamp, unique, uniqueIndex, uuid, type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import type { PostKey } from '@/features/application/data/posts';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();
const dateTime = (name: string) => timestamp(name, { withTimezone: true });

export const applicationStatus = pgEnum('application_status', ['draft', 'submitted']);
export const voucherStatus = pgEnum('voucher_status', ['pending', 'unverified', 'verified', 'rejected']);
export const voucherNumberSequence = pgSequence('voucher_no_seq');

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  cnic: char('cnic', { length: 13 }).unique(),
  mobile: char('mobile', { length: 11 }),
  passwordHash: text('password_hash').notNull(),
  tokenVersion: integer('token_version').notNull().default(0),
  passwordChangedAt: dateTime('password_changed_at'),
  fullName: text('full_name').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (row) => [
  index('users_created_at_idx').on(row.createdAt),
  index('users_registration_page_idx').on(row.createdAt.desc(), row.id),
  check('users_cnic_format', sql`${row.cnic} ~ '^[1-9][0-9]{12}$'`),
  check('users_email_normalized', sql`${row.email} = lower(btrim(${row.email})) AND ${row.email} <> ''`),
]);

export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: char('token_hash', { length: 64 }).notNull().unique(),
  expiresAt: dateTime('expires_at').notNull(),
  usedAt: dateTime('used_at'),
  createdAt: createdAt(),
  requestIp: text('request_ip').notNull(),
}, (row) => [
  index('password_reset_tokens_user_used_idx').on(row.userId, row.usedAt),
]);

export const passwordResetAttempts = pgTable('password_reset_attempts', {
  id: uuid('id').defaultRandom().primaryKey(),
  cnic: char('cnic', { length: 13 }).notNull(),
  ip: text('ip').notNull(),
  succeeded: boolean('succeeded').notNull(),
  throttled: boolean('throttled').notNull().default(false),
  createdAt: createdAt(),
}, (row) => [
  index('password_reset_attempts_cnic_created_idx').on(row.cnic, row.createdAt),
  index('password_reset_attempts_ip_created_idx').on(row.ip, row.createdAt),
]);

export const admins = pgTable('admins', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  passwordHash: text('password_hash').notNull(),
  isSuper: boolean('is_super').notNull().default(false),
  createdBy: uuid('created_by').references((): AnyPgColumn => admins.id, { onDelete: 'set null' }),
  lastLoginAt: dateTime('last_login_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (row) => [
  check('admins_email_normalized', sql`${row.email} = lower(btrim(${row.email})) AND ${row.email} <> ''`),
]);

export const adminAuditLog = pgTable('admin_audit_log', {
  id: uuid('id').defaultRandom().primaryKey(),
  adminId: uuid('admin_id').notNull().references(() => admins.id),
  action: text('action').notNull(),
  targetType: text('target_type'),
  targetId: uuid('target_id'),
  meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
  ip: text('ip').notNull(),
  createdAt: createdAt(),
});

export const adminLoginAttempts = pgTable('admin_login_attempts', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull(),
  ip: text('ip').notNull(),
  succeeded: boolean('succeeded').notNull(),
  createdAt: createdAt(),
}, (row) => [
  index('admin_login_attempts_throttle_idx').on(row.email, row.ip, row.createdAt).where(sql`NOT ${row.succeeded}`),
]);

export type Admin = typeof admins.$inferSelect;

export const applications = pgTable('applications', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().unique().references(() => users.id, { onDelete: 'restrict' }),
  status: applicationStatus('status').notNull().default('draft'),
  version: integer('version').notNull().default(1),
  data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
  fullName: text('full_name'),
  fatherName: text('father_name'),
  dateOfBirth: date('date_of_birth'),
  cnic: char('cnic', { length: 13 }),
  gender: text('gender'),
  domicile: text('domicile'),
  testCentre: text('test_centre'),
  province: text('province'),
  district: text('district'),
  posts: text('posts').array().$type<PostKey[]>(),
  feePerPost: integer('fee_per_post'),
  feeTotal: integer('fee_total'),
  declarationAcceptedAt: dateTime('declaration_accepted_at'),
  submittedAt: dateTime('submitted_at'),
  lastSavedAt: dateTime('last_saved_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (row) => [
  index('applications_status_submitted_idx').on(row.status, row.submittedAt),
  index('applications_province_idx').on(row.province),
  index('applications_test_centre_idx').on(row.testCentre),
  index('applications_posts_idx').using('gin', row.posts),
  uniqueIndex('applications_submitted_cnic_idx').on(row.cnic).where(sql`${row.status} = 'submitted'`),
]);

export const applicationDocuments = pgTable('application_documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  applicationId: uuid('application_id').notNull().references(() => applications.id),
  fieldPath: text('field_path').notNull(),
  position: integer('position').notNull().default(0),
  storageKey: text('storage_key').notNull(),
  contentType: text('content_type').notNull(),
  storageLegacy: boolean('storage_legacy').notNull().default(false),
  bytes: integer('bytes').notNull(),
  originalFilename: text('original_filename').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (row) => [
  unique('application_documents_field_position_unique').on(row.applicationId, row.fieldPath, row.position),
]);

export const pendingAssetDeletions = pgTable('pending_asset_deletions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  storageKey: text('storage_key').notNull(),
  storageLegacy: boolean('storage_legacy').notNull().default(false),
  createdAt: createdAt(),
}, (row) => [
  uniqueIndex('pending_asset_deletions_asset_unique').on(row.userId, row.storageKey).where(sql`NOT ${row.storageLegacy}`),
]);

export const pendingStorageDeletions = pgTable('pending_storage_deletions', {
  id: uuid('id').defaultRandom().primaryKey(),
  storageKey: text('storage_key').notNull(),
  provider: text('provider').$type<'r2' | 'cloudinary'>().notNull(),
  createdAt: createdAt(),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
}, (row) => [
  check('pending_storage_deletions_provider', sql`${row.provider} IN ('r2', 'cloudinary')`),
  index('pending_storage_deletions_retry_idx').on(row.attempts, row.createdAt, row.id),
]);

export type BankSnapshot = {
  feeCategories?: string[];
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  iban: string;
  branch: string;
  branchCode: string;
};

export const vouchers = pgTable('vouchers', {
  id: uuid('id').defaultRandom().primaryKey(),
  voucherNo: text('voucher_no').notNull().unique(),
  applicationId: uuid('application_id').notNull().unique().references(() => applications.id),
  userId: uuid('user_id').notNull().references(() => users.id),
  status: voucherStatus('status').notNull().default('pending'),
  amount: integer('amount').notNull(),
  feePerPost: integer('fee_per_post').notNull(),
  posts: text('posts').array().$type<PostKey[]>().notNull(),
  bankSnapshot: jsonb('bank_snapshot').$type<BankSnapshot>().notNull(),
  issuedAt: dateTime('issued_at').notNull().defaultNow(),
  dueDate: date('due_date').notNull(),
  receiptKey: text('receipt_key'),
  receiptContentType: text('receipt_content_type'),
  receiptFilename: text('receipt_filename'),
  receiptBytes: integer('receipt_bytes'),
  storageLegacy: boolean('storage_legacy').notNull().default(false),
  transactionRef: text('transaction_ref'),
  paidAmount: integer('paid_amount'),
  paidOn: date('paid_on'),
  paymentChannel: text('payment_channel'),
  receiptSubmittedAt: dateTime('receipt_submitted_at'),
  rejectionReason: text('rejection_reason'),
  verifiedAt: dateTime('verified_at'),
  verifiedBy: uuid('verified_by').references(() => admins.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (row) => [
  uniqueIndex('vouchers_transaction_ref_idx').on(row.transactionRef).where(sql`${row.transactionRef} IS NOT NULL`),
  index('vouchers_status_idx').on(row.status),
  index('vouchers_status_receipt_idx').on(row.status, row.receiptSubmittedAt, row.userId),
  index('vouchers_user_id_idx').on(row.userId),
]);

export const applicationEdits = pgTable('application_edits', {
  id: uuid('id').defaultRandom().primaryKey(),
  applicationId: uuid('application_id').notNull().references(() => applications.id),
  userId: uuid('user_id').notNull().references(() => users.id),
  changedPaths: text('changed_paths').array().notNull(),
  before: jsonb('before').$type<Record<string, unknown>>().notNull(),
  after: jsonb('after').$type<Record<string, unknown>>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (row) => [
  index('application_edits_application_id_idx').on(row.applicationId, row.createdAt),
]);

export const loginAttempts = pgTable('login_attempts', {
  id: uuid('id').defaultRandom().primaryKey(),
  cnic: char('cnic', { length: 13 }).notNull(),
  ip: text('ip').notNull(),
  succeeded: boolean('succeeded').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (row) => [
  index('login_attempts_throttle_idx').on(row.cnic, row.ip, row.createdAt).where(sql`NOT ${row.succeeded}`),
]);

export const siteCounters = pgTable('site_counters', {
  key: text('key').primaryKey(),
  count: bigint('count', { mode: 'number' }).notNull().default(0),
  updatedAt: updatedAt(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Application = typeof applications.$inferSelect;
export type NewApplication = typeof applications.$inferInsert;
export type ApplicationDocument = typeof applicationDocuments.$inferSelect;
export type NewApplicationDocument = typeof applicationDocuments.$inferInsert;
export type Voucher = typeof vouchers.$inferSelect;
export type NewVoucher = typeof vouchers.$inferInsert;
export type ApplicationEdit = typeof applicationEdits.$inferSelect;
export type NewApplicationEdit = typeof applicationEdits.$inferInsert;
export type LoginAttempt = typeof loginAttempts.$inferSelect;
export type NewLoginAttempt = typeof loginAttempts.$inferInsert;
