import { sql } from 'drizzle-orm';
import {
  boolean, char, check, date, index, integer, jsonb, pgEnum, pgSequence, pgTable,
  text, timestamp, unique, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';
import type { PostKey } from '@/features/application/data/posts';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();
const dateTime = (name: string) => timestamp(name, { withTimezone: true });

export const userRole = pgEnum('user_role', ['user', 'admin']);
export const applicationStatus = pgEnum('application_status', ['draft', 'submitted']);
export const voucherStatus = pgEnum('voucher_status', ['pending', 'unverified', 'verified']);
export const voucherNumberSequence = pgSequence('voucher_no_seq');

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name').notNull(),
  role: userRole('role').notNull().default('user'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (row) => [
  check('users_email_normalized', sql`${row.email} = lower(btrim(${row.email})) AND ${row.email} <> ''`),
]);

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
  posts: text('posts').array().$type<PostKey[]>(),
  feePerPost: integer('fee_per_post'),
  feeTotal: integer('fee_total'),
  declarationAcceptedAt: dateTime('declaration_accepted_at'),
  submittedAt: dateTime('submitted_at'),
  lastSavedAt: dateTime('last_saved_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (row) => [
  uniqueIndex('applications_submitted_cnic_idx').on(row.cnic).where(sql`${row.status} = 'submitted'`),
]);

export const applicationDocuments = pgTable('application_documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  applicationId: uuid('application_id').notNull().references(() => applications.id),
  fieldPath: text('field_path').notNull(),
  position: integer('position').notNull().default(0),
  cloudinaryPublicId: text('cloudinary_public_id').notNull(),
  secureUrl: text('secure_url').notNull(),
  resourceType: text('resource_type').notNull(),
  deliveryType: text('delivery_type').notNull(),
  format: text('format').notNull(),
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
  publicId: text('public_id').notNull(),
  resourceType: text('resource_type').notNull(),
  deliveryType: text('delivery_type').notNull(),
  createdAt: createdAt(),
}, (row) => [
  unique('pending_asset_deletions_asset_unique').on(row.userId, row.publicId, row.resourceType, row.deliveryType),
]);

export type BankSnapshot = {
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
  receiptPublicId: text('receipt_public_id'),
  receiptUrl: text('receipt_url'),
  receiptFormat: text('receipt_format'),
  transactionRef: text('transaction_ref'),
  paidAmount: integer('paid_amount'),
  paidOn: date('paid_on'),
  paymentChannel: text('payment_channel'),
  receiptSubmittedAt: dateTime('receipt_submitted_at'),
  verifiedAt: dateTime('verified_at'),
  verifiedBy: uuid('verified_by').references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (row) => [
  uniqueIndex('vouchers_transaction_ref_idx').on(row.transactionRef).where(sql`${row.transactionRef} IS NOT NULL`),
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
  email: text('email').notNull(),
  ip: text('ip').notNull(),
  succeeded: boolean('succeeded').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (row) => [
  index('login_attempts_throttle_idx').on(row.email, row.ip, row.createdAt).where(sql`NOT ${row.succeeded}`),
]);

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
