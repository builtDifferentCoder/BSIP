import 'server-only';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { documentsPdfPolicy, type ApplicationConfig } from '@/features/application/config';
import { canChangeTestCentre, closedCentreMessage, diffLockedPaths, diffValuePaths, isLockedPath, valueAtPath } from '@/features/application/locked-fields';
import { editableValues, restoreEditable } from '@/features/application/local-backup/editable';
import { checkEligibility } from '@/features/application/logic/eligibility';
import { withAccountContact, type AccountContact } from '@/features/application/logic/account-contact';
import { contentTypeForExtension, fileIdentitySchema, fileRefSchema } from '@/features/application/schema/file-ref';
import { draftSchema, type DraftValues } from '@/features/application/schema/draft';
import { deriveApplicationTotals, normalizeForPosts } from '@/features/application/schema/normalize';
import { isCurrentApplicationFile } from '@/features/application/schema/file-fields';
import { recoverApplicationDraft } from '@/features/application/schema/draft-recovery';
import { feeBreakdown } from '@/features/application/logic/fees';
import { submitSchema } from '@/features/application/schema/submit';
import { testCenters } from '@/features/application/test-centers';
import * as r2 from '../storage/r2';
import { RouteError } from '../auth/errors';
import type { Database, Transaction } from '../db/connection';
import { applications, applicationDocuments, applicationEdits, pendingAssetDeletions, vouchers, users, type Application } from '../db/schema';
import { documentSlot, splitDocuments, toFileRef, withDocuments, type DocumentSlot } from './documents';
import { fileField, uploadFormat } from './file-fields';
import { applicationSettings, voucherSettings, type VoucherSettings } from './settings';

type Executor = Database | Transaction;
export type ApplicationWrite = { values: Record<string, unknown>; version?: number | null };
type Storage = r2.AssetStorage;

function invalidFields(issues: z.ZodIssue[]) {
  return new RouteError(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', undefined,
    { fields: issues.flatMap((issue) => issue.code === 'unrecognized_keys' ?
      issue.keys.map((key) => ({ path: [...issue.path, key].join('.'), message: issue.message })) :
      [{ path: issue.path.join('.'), message: issue.message }]) });
}

function lockError(paths: string[]) {
  return new RouteError(403, 'LOCKED_FIELD', 'These fields cannot be changed after submission.', undefined, {
    fields: paths.map((path) => ({ path, message: 'This field is locked after submission.' })),
  });
}

function records(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function mergePatch(previous: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  return { ...previous, ...Object.fromEntries(Object.entries(patch).map(([key, value]) => {
    const prior = Object.hasOwn(previous, key) ? previous[key] : undefined;
    return [key, value && typeof value === 'object' && !Array.isArray(value) &&
      prior && typeof prior === 'object' && !Array.isArray(prior)
      ? mergePatch(records(prior), records(value)) : value];
  })) };
}

function omitKeys(values: Record<string, unknown>, keys: readonly string[]) {
  return Object.fromEntries(Object.entries(values).filter(([key]) => !keys.includes(key)));
}

function editableLegacyInput(values: Record<string, unknown>, savedAcademicCount: number) {
  const result = omitKeys(values, ['declarationAccepted', 'driving', 'relevantQualification', 'relevantQualificationOther', 'technical']);
  if (Object.hasOwn(result, 'personal') && result.personal && typeof result.personal === 'object' && !Array.isArray(result.personal)) {
    result.personal = omitKeys(records(result.personal), ['fullName', 'fatherName', 'dateOfBirth', 'cnic', 'gender', 'photo', 'domicile']);
  }
  if (Array.isArray(result.academics)) {
    result.academics = [...Array.from({ length: savedAcademicCount }, () => ({})), ...result.academics.slice(savedAcademicCount)];
  }
  return result;
}

function extractedLocation(values: DraftValues) {
  const address = values.personal?.address;
  return {
    testCentre: values.testCenter ?? null,
    province: address?.province ?? null,
    district: (address?.district === 'Other' ? address.districtOther : address?.district) ?? null,
  };
}

function withAccount(values: Record<string, unknown>, account: AccountContact & { cnic: string }) {
  const personal = values.personal;
  if (personal !== undefined && (personal === null || typeof personal !== 'object' || Array.isArray(personal))) return values;
  return withAccountContact({ ...values, personal: { ...records(personal), cnic: account.cnic } }, account);
}

function withoutClientFees(values: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(values).filter(([key]) => key !== 'feeTotal' && key !== 'feePerPost'));
}

/** The reference identity is locked. Provider metadata and expiring URLs are server-owned. */
function comparableLocks(values: Record<string, unknown>) {
  function compact(value: unknown) {
    return records(value).key !== undefined ? { key: records(value).key } : value;
  }

  function compactFields(value: unknown, fields: string[]) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return { ...records(value), ...Object.fromEntries(fields.filter((field) => Object.hasOwn(value, field))
      .map((field) => [field, compact(records(value)[field])])) };
  }

  const copy = { ...values };
  if ('personal' in copy) copy.personal = compactFields(copy.personal, ['photo']);
  if ('driving' in copy) copy.driving = compactFields(copy.driving, ['front', 'back']);
  if (copy.technical && typeof copy.technical === 'object' && !Array.isArray(copy.technical)) {
    const technical = records(compactFields(copy.technical, ['certificate']));
    if (Array.isArray(technical.licences)) {
      technical.licences = technical.licences.map((licence) => compactFields(licence, ['certificate']));
    }
    if ('pcaa' in technical) technical.pcaa = compactFields(technical.pcaa, ['photo', 'validUptoPhoto']);
    copy.technical = technical;
  }
  return copy;
}

function constraintName(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('constraint' in error && typeof error.constraint === 'string') return error.constraint;
  return error instanceof Error && error.cause !== error ? constraintName(error.cause) : undefined;
}

export function createApplicationService(
  database: Executor, storage: Storage, config: ApplicationConfig,
  getVoucherSettings: () => VoucherSettings,
) {
  const draft = draftSchema(config);
  const incompleteDraft = draftSchema(config, undefined, { allowIncompleteTechnical: true });
  const submit = submitSchema(config);

  function savedTestCentre(data: Record<string, unknown>) {
    return typeof data.testCenter === 'string' ? data.testCenter : undefined;
  }

  function parse(values: Record<string, unknown>, complete: boolean, submitted?: Application, currentDraft?: Application) {
    const input = withoutClientFees(submitted ? values : recoverApplicationDraft(values));
    // A retired draft centre is cleared so the applicant can select a replacement.
    if (!submitted && typeof input.testCenter === 'string' && !testCenters.includes(input.testCenter)) delete input.testCenter;
    const savedQuals = currentDraft && valueAtPath(recoverApplicationDraft(currentDraft.data), 'technical.qualifications');
    const retainIncomplete = savedQuals !== undefined &&
      JSON.stringify(savedQuals) === JSON.stringify(valueAtPath(input, 'technical.qualifications'));
    const schema = submitted ? submitSchema(config, { testCentre: savedTestCentre(submitted.data),
      legacy: !records(submitted.data.technical).qualifications }) : complete ? submit : retainIncomplete ? incompleteDraft : draft;
    const result = schema.safeParse(input);
    if (!result.success) throw invalidFields(result.error.issues);
    const missingContact = (['mobile', 'email'] as const).filter((key) => !result.data.personal?.[key]);
    if (missingContact.length) throw invalidFields(missingContact.map((key) => ({
      code: 'custom', path: ['personal', key], message: key === 'mobile' ? 'Enter your mobile number.' : 'Enter your email address.',
    })));
    return normalizeForPosts(result.data);
  }

  async function lockOwner(tx: Transaction, userId: string) {
    const [owner] = await tx.select({ cnic: users.cnic, mobile: users.mobile, email: users.email }).from(users).where(eq(users.id, userId)).for('update');
    if (!owner?.cnic) throw new RouteError(401, 'UNAUTHENTICATED', 'Log in to continue.');
    return { ...owner, cnic: owner.cnic };
  }

  async function mine(tx: Transaction, userId: string, lock: 'update' | 'share') {
    const [row] = await tx.select().from(applications).where(eq(applications.userId, userId)).for(lock);
    return row;
  }

  async function previousFiles(tx: Transaction, row: Application) {
    return (await tx.select().from(applicationDocuments).where(eq(applicationDocuments.applicationId, row.id)))
      .map((document) => ({ id: document.id, fieldPath: document.fieldPath, position: document.position,
        storageLegacy: document.storageLegacy, file: toFileRef(document) }));
  }

  function expandFileReferences(values: Record<string, unknown>, stored: readonly DocumentSlot[]) {
    const result = { ...values };
    for (const [group, name] of [['personal', 'photo'], ['documents', 'bundle']] as const) {
      const data = records(values[group]);
      const reference = fileIdentitySchema.safeParse(data[name]);
      if (!reference.success) continue;
      const file = stored.find((slot) => slot.fieldPath === group + '.' + name && slot.file.key === reference.data.key)?.file;
      const contentType = file?.contentType ?? contentTypeForExtension(reference.data.key.split('.').at(-1) ?? '');
      // Verify the actual metadata in replaceFiles before persisting a new reference.
      if (contentType) result[group] = { ...data, [name]: { ...reference.data, contentType, bytes: file?.bytes ?? 1 } };
    }
    return result;
  }

  async function readView(tx: Transaction, userId: string, row: Application | undefined, account: AccountContact & { cnic: string }) {
    if (!row) return { application: null, documents: [], voucher: null };
    const files = await previousFiles(tx, row);
    const [voucher] = await tx.select().from(vouchers)
      .where(and(eq(vouchers.applicationId, row.id), eq(vouchers.userId, userId)));
    const stored = withAccount(omitKeys(row.data, ['legacy']), account);
    const recovered = row.status === 'draft' ? recoverApplicationDraft(stored) : stored;
    const activeFiles = files.flatMap((file) => {
      const fieldPath = file.fieldPath;
      return isCurrentApplicationFile(fieldPath) ? [file] : [];
    });
    const data = withDocuments(recovered, activeFiles);
    const values = row.status === 'submitted' ? data as DraftValues :
      draftSchema(config, savedTestCentre(stored), { allowIncompleteTechnical: true, allowMissingStreams: true }).parse(data);
    const totals = deriveApplicationTotals(values, { ...config, feePerPost: row.feePerPost ?? config.feePerPost });
    if (row.status === 'submitted' && row.feeTotal !== null) totals.feeTotal = row.feeTotal;
    const documents = await Promise.all(activeFiles.map(async ({ fieldPath, position, file, storageLegacy }) => ({
      fieldPath, position, file: { ...file, storageLegacy,
        viewUrl: storageLegacy ? undefined : await storage.signedUrl(file.key, { filename: file.originalFilename }) },
    })));
    return { application: { ...row, data: withDocuments(recovered, documents), totals }, documents, voucher: voucher ?? null };
  }

  async function checkVersion(tx: Transaction, userId: string, current: Application | undefined, version: number | null | undefined, account: AccountContact & { cnic: string }) {
    if (version === undefined || (current ? current.version === version : version === null || version === 0)) return;
    throw new RouteError(409, 'VERSION_CONFLICT', 'Your application changed. Review the latest saved version.',
      undefined, { current: await readView(tx, userId, current, account) });
  }

  async function replaceFiles(tx: Transaction, userId: string, row: Application, values: DraftValues) {
    const { data, documents } = splitDocuments(values);
    const previous = await previousFiles(tx, row);
    const bySlot = new Map(previous.map((document) => [documentSlot(document), document]));
    const byKey = new Map(previous.map((document) => [document.file.key, document]));
    const verifiedIds = new Set<string>();
    const canonical: DocumentSlot[] = [];
    const insert: (typeof applicationDocuments.$inferInsert)[] = [];

    for (const proposed of documents.filter(({ fieldPath }) => isCurrentApplicationFile(fieldPath))) {
      if (verifiedIds.has(proposed.file.key)) {
        throw new RouteError(422, 'INVALID_FILE', 'Use a separate upload for each file slot.', undefined,
          { fields: [{ path: proposed.fieldPath, message: 'Upload a separate file for this slot.' }] });
      }
      verifiedIds.add(proposed.file.key);
      const key = documentSlot(proposed);
      const same = bySlot.get(key);
      if (same?.file.key === proposed.file.key) {
        bySlot.delete(key);
        canonical.push(same);
        continue;
      }
      const existing = byKey.get(proposed.file.key);
      const moved = existing?.fieldPath === proposed.fieldPath && fileField(proposed.fieldPath)?.multiple ? existing : undefined;
      const file = moved?.file ?? { ...await storage.verifyObject(proposed.file.key, userId, proposed.fieldPath),
        originalFilename: proposed.file.originalFilename };
      if (proposed.fieldPath === 'documents.bundle' && !fileRefSchema(documentsPdfPolicy(config), ['pdf']).safeParse(file).success) {
        throw new RouteError(422, 'INVALID_FILE', 'Choose a PDF within the document bundle limit.', undefined, {
          fields: [{ path: proposed.fieldPath, message: 'Choose a PDF within the document bundle limit.' }],
        });
      }
      canonical.push({ ...proposed, file });
      insert.push({
        applicationId: row.id, fieldPath: proposed.fieldPath, position: proposed.position,
        storageKey: file.key, contentType: file.contentType, storageLegacy: moved?.storageLegacy,
        bytes: file.bytes, originalFilename: file.originalFilename,
      });
    }
    const removed = [...bySlot.values()].filter(({ fieldPath }) =>
      row.status !== 'submitted' || isCurrentApplicationFile(fieldPath));
    if (removed.length) {
      await tx.delete(applicationDocuments).where(and(eq(applicationDocuments.applicationId, row.id),
        inArray(applicationDocuments.id, removed.map(({ id }) => id))));
      const obsolete = removed.filter(({ file, storageLegacy }) => !storageLegacy && !verifiedIds.has(file.key)).map(({ file }) => ({
        userId, storageKey: file.key,
      }));
      if (obsolete.length) await tx.insert(pendingAssetDeletions).values(obsolete).onConflictDoNothing();
    }
    if (insert.length) await tx.insert(applicationDocuments).values(insert);
    return { data, canonical };
  }

  async function cleanup(userId: string) {
    try {
      await database.transaction(async (tx) => {
        const [pending] = await tx.select({ id: pendingAssetDeletions.id }).from(pendingAssetDeletions)
          .where(eq(pendingAssetDeletions.userId, userId)).limit(1);
        if (!pending) return;
        await lockOwner(tx, userId);
        const jobs = await tx.select().from(pendingAssetDeletions)
          .where(eq(pendingAssetDeletions.userId, userId)).orderBy(desc(pendingAssetDeletions.createdAt)).limit(10);
        const current = await mine(tx, userId, 'share');
        const live = current ? await previousFiles(tx, current) : [];
        const referenced = new Set(live.map(({ file }) => file.key));
        const outcomes = await Promise.allSettled(jobs.map(async (job) => {
          if (!job.storageLegacy && !referenced.has(job.storageKey)) await storage.deleteObject(job.storageKey);
          return job.id;
        }));
        const completed = outcomes.flatMap((outcome) => outcome.status === 'fulfilled' ? [outcome.value] : []);
        if (completed.length) await tx.delete(pendingAssetDeletions).where(inArray(pendingAssetDeletions.id, completed));
        if (completed.length < jobs.length) console.warn('File cleanup will retry after a later application request.');
      });
    } catch {
      console.warn('Could not process pending file deletions.');
    }
  }

  async function draftRow(tx: Transaction, userId: string) {
    const [row] = await tx.insert(applications).values({ userId }).returning();
    return row;
  }

  return {
    retryAssetDeletions: cleanup,

    async getMine(userId: string) {
      return database.transaction(async (tx) => {
        const [owner] = await tx.select({ cnic: users.cnic, mobile: users.mobile, email: users.email }).from(users).where(eq(users.id, userId));
        if (!owner?.cnic) throw new RouteError(401, 'UNAUTHENTICATED', 'Log in to continue.');
        return readView(tx, userId, await mine(tx, userId, 'share'), { ...owner, cnic: owner.cnic });
      });
    },

    async issueUpload(userId: string, input: { fieldPath: string; originalFilename: string; contentType: string; bytes: number }) {
      const field = fileField(input.fieldPath);
      if (!field || (field.kind === 'application' && !isCurrentApplicationFile(input.fieldPath))) throw new RouteError(422, 'INVALID_FILE_FIELD', 'Choose an upload field from the application.');
      const format = uploadFormat(input.originalFilename, input.contentType);
      const allowedFormats = config.allowedUploadTypes.map((value) => value === '.jpeg' ? 'jpg' : value.slice(1));
      const bundle = input.fieldPath === 'documents.bundle';
      const maxBytes = bundle ? documentsPdfPolicy(config).maxUploadBytes : config.maxUploadBytes;
      if (input.bytes > maxBytes || (bundle ? format !== 'pdf' : !allowedFormats.includes(format) || (field.photo && format === 'pdf'))) {
        throw new RouteError(422, 'INVALID_FILE', 'Choose a supported file within the upload limit.');
      }
      return database.transaction(async (tx) => {
        const row = await mine(tx, userId, 'share');
        if (field.kind === 'receipt') {
          const [voucher] = row ? await tx.select({ status: vouchers.status }).from(vouchers)
            .where(and(eq(vouchers.applicationId, row.id), eq(vouchers.userId, userId))).for('share') : [];
          if (voucher?.status !== 'pending') throw new RouteError(409, 'RECEIPT_UNAVAILABLE', 'A pending voucher is required to upload a receipt.');
        } else if (row?.status === 'submitted' && isLockedPath(input.fieldPath)) throw lockError([input.fieldPath]);
        return storage.createUploadUrl({ ...input, userId, kind: field.kind });
      });
    },

    async saveDraft(userId: string, input: ApplicationWrite) {
      const result = await database.transaction(async (tx) => {
        const account = await lockOwner(tx, userId);
        const { cnic } = account;
        const current = await mine(tx, userId, 'update');
        if (current?.status === 'submitted') throw new RouteError(409, 'SUBMITTED', 'This application has already been submitted.');
        await checkVersion(tx, userId, current, input.version, account);
        const inputValues = expandFileReferences(input.values, current ? await previousFiles(tx, current) : []);
        const values = parse(withAccount(inputValues, account), false, undefined, current);
        const row = current ?? await draftRow(tx, userId);
        const files = await replaceFiles(tx, userId, row, values);
        const [saved] = await tx.update(applications).set({
          data: files.data, cnic, version: current ? current.version + 1 : row.version, lastSavedAt: new Date(),
        }).where(and(eq(applications.id, row.id), eq(applications.userId, userId))).returning();
        return readView(tx, userId, saved, account);
      });
      await cleanup(userId);
      return result;
    },

    async submit(userId: string, input: ApplicationWrite) {
      let result;
      try {
        result = await database.transaction(async (tx) => {
          const account = await lockOwner(tx, userId);
          const { cnic } = account;
          const current = await mine(tx, userId, 'update');
          if (current?.status === 'submitted') {
            throw new RouteError(409, 'ALREADY_SUBMITTED', 'This application has already been submitted.');
          }
          await checkVersion(tx, userId, current, input.version, account);
          const inputValues = expandFileReferences(input.values, current ? await previousFiles(tx, current) : []);
          const values = parse(withAccount(inputValues, account), true);
          const payment = getVoucherSettings();
          const row = current ?? await draftRow(tx, userId);
          const files = await replaceFiles(tx, userId, row, values);
          const authoritative = draft.parse(withDocuments(files.data, files.canonical));
          const eligibility = checkEligibility(authoritative, config);
          if (eligibility.status === 'incomplete' || eligibility.status === 'not_eligible') {
            throw new RouteError(422, 'NOT_ELIGIBLE', 'Complete the eligibility requirements before submitting.', undefined,
              { fields: [...eligibility.incomplete, ...eligibility.fails] });
          }
          const { personal, posts } = authoritative;
          if (!personal || !posts) throw new Error('Submission validation did not produce a complete application.');
          const { feeTotal } = deriveApplicationTotals(authoritative, config);
          const now = new Date();
          const dueDate = new Date(config.today + 'T00:00:00Z');
          dueDate.setUTCDate(dueDate.getUTCDate() + payment.validDays);
          await tx.update(applications).set({
            status: 'submitted', version: row.version + 1, data: files.data, ...extractedLocation(authoritative),
            fullName: personal.fullName, fatherName: personal.fatherName, dateOfBirth: personal.dateOfBirth,
            cnic, gender: personal.gender, domicile: personal.domicile, posts,
            feePerPost: config.feePerPost, feeTotal, lastSavedAt: now, submittedAt: now, declarationAcceptedAt: now,
          }).where(and(eq(applications.id, row.id), eq(applications.userId, userId)));
          const sequence = await tx.execute<{ value: string }>(sql`SELECT nextval('voucher_no_seq')::text AS value`);
          const voucherNo = payment.prefix + config.today.slice(0, 4) + '-' + sequence.rows[0].value.padStart(6, '0');
          const [voucher] = await tx.insert(vouchers).values({
            voucherNo, applicationId: row.id, userId, amount: feeTotal, feePerPost: config.feePerPost,
            posts, bankSnapshot: { ...payment.bank, feeCategories: feeBreakdown(posts, config.feePerPost, authoritative.postLicenceStreams).map(({ category }) => category) }, issuedAt: now, dueDate: dueDate.toISOString().slice(0, 10),
          }).returning();
          return voucher;
        });
      } catch (error) {
        if (constraintName(error) === 'applications_submitted_cnic_idx') {
          throw new RouteError(409, 'CNIC_ALREADY_SUBMITTED', 'An application has already been submitted with this CNIC.');
        }
        throw error;
      }
      await cleanup(userId);
      return result;
    },

    async updateSubmitted(userId: string, input: ApplicationWrite) {
      const result = await database.transaction(async (tx) => {
        const account = await lockOwner(tx, userId);
        const row = await mine(tx, userId, 'update');
        if (row?.status !== 'submitted') throw new RouteError(409, 'NOT_SUBMITTED', 'Submit the application before updating it.');
        await checkVersion(tx, userId, row, input.version, account);
        const storedFiles = (await previousFiles(tx, row)).filter(({ fieldPath }) => isCurrentApplicationFile(fieldPath));
        const previous = withDocuments(withAccount(omitKeys(row.data, ['legacy']), account), storedFiles);
        const technical = records(previous.technical);
        const legacy = !Array.isArray(technical.qualifications);
        const patch = withoutClientFees(expandFileReferences(input.values, storedFiles));
        const mergedPatch = mergePatch(previous, patch);
        if (records(patch.documents).bundle === null) mergedPatch.documents = omitKeys(records(mergedPatch.documents), ['bundle']);
        if (Object.hasOwn(patch, 'testCenter') && patch.testCenter !== previous.testCenter &&
            !canChangeTestCentre(config.today, config.closingDate)) {
          throw new RouteError(403, 'LOCKED_FIELD', closedCentreMessage, undefined, {
            fields: [{ path: 'testCenter', message: closedCentreMessage }],
          });
        }
        const merged = withAccount(mergedPatch, account);
        const locked = diffLockedPaths(comparableLocks(previous), comparableLocks(merged));
        if (locked.length) throw lockError(locked);
        const savedAcademics = (previous as DraftValues).academics ?? [];
        const parsed = draftSchema(config, savedTestCentre(row.data), {
          allowMissingStreams: legacy, allowRetiredFields: legacy,
        }).safeParse(legacy ? editableLegacyInput(merged, savedAcademics.length) : merged);
        if (!parsed.success) throw invalidFields(parsed.error.issues);

        const appended = parsed.data.academics?.slice(savedAcademics.length) ?? [];
        const issues: z.ZodIssue[] = [];
        appended.forEach((academic, offset) => {
          const index = savedAcademics.length + offset;
          const requireField = (valid: boolean, field: string, message: string) => {
            if (!valid) issues.push({ code: 'custom', path: ['academics', index, field], message });
          };
          requireField(!!academic.level, 'level', 'Select a qualification.');
          requireField(!!academic.institute, 'institute', 'Enter the institute or board.');
          requireField(academic.obtained !== undefined, 'obtained', 'Enter obtained marks / CGPA.');
          requireField(academic.total !== undefined, 'total', 'Enter total marks / CGPA.');
          if (academic.level === 'Other') requireField(!!academic.levelOther, 'levelOther', 'Specify the qualification level.');
        });
        if (issues.length) throw invalidFields(issues);
        if (Object.hasOwn(patch, 'testCenter') && !parsed.data.testCenter) {
          throw invalidFields([{ code: 'custom', path: ['testCenter'], message: 'Select a preferred test centre.' }]);
        }
        const values = legacy ? {
          ...restoreEditable(previous as DraftValues, editableValues(normalizeForPosts(parsed.data))),
          testCenter: parsed.data.testCenter,
        } : parse(merged, true, row);
        if (parsed.data.academics) {
          // Validation and normalization must not rewrite historical locked rows.
          values.academics = [...savedAcademics, ...appended.map(({ levelOther, ...academic }) =>
            academic.level === 'Other' ? { ...academic, levelOther } : academic)];
        }
        const files = await replaceFiles(tx, userId, row, values);
        const current = withDocuments(files.data, files.canonical);
        const changedPaths = diffValuePaths(previous, current);
        if (!changedPaths.length) return readView(tx, userId, row, account);
        const snapshot = (values: Record<string, unknown>) =>
          Object.fromEntries(changedPaths.map((path) => [path, valueAtPath(values, path) ?? null]));
        const [saved] = await tx.update(applications).set({
          data: row.data.legacy === true ? { ...files.data, legacy: true } : files.data,
          ...extractedLocation(values), cnic: account.cnic, version: row.version + 1, lastSavedAt: new Date(),
        }).where(and(eq(applications.id, row.id), eq(applications.userId, userId))).returning();
        await tx.insert(applicationEdits).values({
          applicationId: row.id, userId, changedPaths, before: snapshot(previous), after: snapshot(current),
        });
        return readView(tx, userId, saved, account);
      });
      await cleanup(userId);
      return result;
    },
  };
}

export async function applicationService() {
  const { db } = await import('../db/client');
  return createApplicationService(db, r2, applicationSettings(), voucherSettings);
}
