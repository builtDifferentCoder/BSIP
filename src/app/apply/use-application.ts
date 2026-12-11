'use client';

import { removedMessage } from '@/components/ui/FileField';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useForm, useWatch, type FieldPath } from 'react-hook-form';
import type { z } from 'zod';
import { ApplicationRequestError, requestJson, type ApplicationView, type FormFieldError } from '@/features/application/client-api';
import { documentsPdfPolicy, type ApplicationConfig } from '@/features/application/config';
import { canChangeTestCentre, isLockedPath, valueAtPath } from '@/features/application/locked-fields';
import { withAccountContact } from '@/features/application/logic/account-contact';
import type { PostLicenceStreams } from '@/features/application/data/post-streams';
import type { PostKey } from '@/features/application/data/posts';
import { qualificationOptionsFor } from '@/features/application/logic/derive';
import { checkEligibility, type EligibilityResult } from '@/features/application/logic/eligibility';
import { editableValues, restoreEditable, submittedPatch } from '@/features/application/local-backup/editable';
import { prepareOfflinePage } from '@/features/application/local-backup/offline';
import {
  clearBackup, clearSavedFiles, clearSavedValues, readApplicationPreference, readBackup, readFiles,
  writeApplicationPreference, writeBackup, writeFiles, type PendingFiles,
} from '@/features/application/local-backup/storage';
import { draftSchema, type DraftValues } from '@/features/application/schema/draft';
import {
  isApplicationFilePath, isMultipleApplicationFile as multiple,
  MAX_FILES_PER_FIELD, isCurrentApplicationFile, isRetiredApplicationFilePath, type ApplicationFilePath,
} from '@/features/application/schema/file-fields';
import { fileIdentity, fileRefShape, type FileRef } from '@/features/application/schema/file-ref';
import { withoutInactivePostFields } from '@/features/application/schema/normalize';
import { recoverApplicationDraft } from '@/features/application/schema/draft-recovery';
import { pageSchemas } from '@/features/application/schema/pages';
import { activeSteps, stepForField, type ApplicationStep, type EditableStep } from '@/features/application/steps';
import { submitSchema } from '@/features/application/schema/submit';
import { logout, registerLogoutCleanup, registerLogoutGuard } from '@/features/auth/logout';
import { pickedFileError, uploadDocument, uploadSizeError } from '@/features/uploads/client';
import { prepareDocument } from '@/features/uploads/compress';
import { publicEnv } from '@/lib/env';

type UploadPath = ApplicationFilePath;
type FileStatus = { text: string; error?: boolean };
const blank: ApplicationView = { application: null };

function fileAncestor(path: string) {
  const parts = path.split('.');
  while (parts.length) {
    const candidate = parts.join('.');
    if (isApplicationFilePath(candidate)) return candidate;
    parts.pop();
  }
}

function snapshotKey(values: DraftValues) {
  function compact(key: string, value: unknown): unknown {
    if (value === '' || (key === 'declarationAccepted' && value === false)) return undefined;
    if (Array.isArray(value)) {
      if (!value.length) return undefined;
      const rows = value.map((item) => compact('row', item));
      if ((key === 'orgs' || key === 'additionalInformation') && rows.every((row) => row === undefined)) return undefined;
      return rows;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
      const present = entries.map(([name, entry]) => [name, compact(name, entry)] as const)
        .filter(([, entry]) => entry !== undefined);
      return present.length || !key ? Object.fromEntries(present) : undefined;
    }
    return value;
  }
  return JSON.stringify(compact('', values));
}

function withUploads(formValues: DraftValues, uploaded: Partial<Record<UploadPath, FileRef[]>>) {
  const values = structuredClone(formValues);
  for (const [path, files] of Object.entries(uploaded)) {
    if (!files?.length || !isCurrentApplicationFile(path)) continue;
    const parts = path.split('.');
    const key = parts.pop()!;
    let parent: Record<string, unknown> = values;
    for (const [index, part] of parts.entries()) {
      const next = parent[part] ??= /^\d+$/.test(parts[index + 1] ?? '') ? [] : {};
      if (Array.isArray(parent)) {
        for (let row = 0; row < Number(part); row++) parent[row] ??= {};
      }
      parent = next as Record<string, unknown>;
    }
    const previous = parent[key];
    parent[key] = multiple(path) ? [...(Array.isArray(previous) ? previous : []), ...files] : files[0];
  }
  return values;
}

export function focusApplicationField(path: string) {
  const file = fileAncestor(path);
  const field = document.getElementById(file ?? path) ?? document.getElementById(path.replace(/\.\d+(?:\..*)?$/, '')) ??
    document.getElementById('post-specific');
  const target = field instanceof HTMLSelectElement && field.disabled && (path === 'personal.address.district' || path === 'personal.address.city')
    ? document.getElementById('personal.address.province') : field;
  target?.scrollIntoView({ block: 'center' });
  target?.focus({ preventScroll: true });
}

export function useApplication(userId: string, config: ApplicationConfig, email: string, mobile: string | null) {
  const router = useRouter();
  const [view, setView] = useState<ApplicationView>(blank);
  const submitted = view.application?.status === 'submitted';
  const testCentreEditable = canChangeTestCentre(config.today, config.closingDate);
  const submittedFee = submitted ? view.application?.feeTotal : undefined;
  const submittedFeeRate = submitted ? view.application?.feePerPost : undefined;
  const savedCentre = submitted ? view.application?.data.testCenter : undefined;
  const contact = useMemo(() => ({ email, mobile }), [email, mobile]);
  const draft = useMemo(() => draftSchema(config, savedCentre, {
    allowMissingStreams: submitted, allowRetiredFields: submitted, allowIncompleteTechnical: true,
  }), [config, savedCentre, submitted]);
  const submit = useMemo(() => submitSchema(config), [config]);
  const pages = useMemo(() => pageSchemas(config), [config]);
  const form = useForm<DraftValues>({
    resolver: zodResolver(draft as z.ZodType<DraftValues, DraftValues>), mode: 'onChange', defaultValues: {},
  });
  const { reset, getValues, setValue, setError, clearErrors, control } = form;
  const values = useWatch({ control });
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(true);
  const [reconnected, setReconnected] = useState(false);
  const [syncQueued, setSyncQueued] = useState(false);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const [restored, setRestored] = useState(false);
  const [error, setMessage] = useState('');
  const [fieldAttention, setFieldAttention] = useState<{ path: string }>();
  const [conflict, setConflict] = useState<ApplicationView>();
  const [eligibility, setEligibility] = useState<EligibilityResult>();
  const [pending, setPending] = useState<PendingFiles>({});
  const [statuses, setStatuses] = useState<Partial<Record<UploadPath, FileStatus>>>({});
  const [dialog, setDialog] = useState<HTMLElement>();
  const [dialogError, setDialogError] = useState('');
  const [dialogBusy, setDialogBusy] = useState(false);
  const server = useRef<ApplicationView>(blank);
  const serverLoaded = useRef(false);
  const activeVersion = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const [savedAcademicCount, setSavedAcademicCount] = useState(0);
  const savedAcademicCountRef = useRef(0);
  const loaded = useRef(false);
  const stopped = useRef(false);
  const operation = useRef(false);
  const requestController = useRef<AbortController | null>(null);
  const lastBackup = useRef('');
  const lastWrittenAt = useRef<number | undefined>(undefined);
  const hasUnbackedFiles = useRef(new Set<UploadPath>());
  const fileState = useRef<PendingFiles>({});
  const prepareTasks = useRef(new Map<UploadPath, Promise<void>>());
  const uploadTasks = useRef(new Map<UploadPath, Promise<FileRef[]>>());
  const fileWrites = useRef(new Map<UploadPath, Promise<void>>());
  const controllers = useRef(new Map<UploadPath, AbortController>());
  const uploads = useRef<Partial<Record<UploadPath, FileRef[]>>>({});

  const currentSnapshot = useCallback(() => {
    const value = getValues();
    return submittedRef.current ? editableValues(value, savedAcademicCountRef.current) : value;
  }, [getValues]);

  const preciseDirty = useCallback(() => {
    const saved = withAccountContact(server.current.application?.data ?? {}, contact);
    const baseline = submittedRef.current ? editableValues(saved, savedAcademicCountRef.current) : saved;
    return snapshotKey(currentSnapshot()) !== snapshotKey(baseline) ||
      Object.values(fileState.current).some((files) => files.length) || prepareTasks.current.size > 0;
  }, [contact, currentSnapshot]);

  const flush = useCallback((force = false) => {
    if (stopped.current || !loaded.current) return;
    try {
      if (!force && !preciseDirty() && readApplicationPreference(userId, 'sync') !== '1') {
        clearSavedValues(userId, lastWrittenAt.current);
        lastWrittenAt.current = undefined;
        lastBackup.current = '';
        return;
      }
      const snapshot = currentSnapshot();
      const encoded = snapshotKey(snapshot);
      if (!force && lastBackup.current === encoded) return;
      const updatedAt = Date.now();
      writeBackup({ userId, values: snapshot, updatedAt, serverVersion: activeVersion.current,
        submitted: submittedRef.current, savedAcademicCount: savedAcademicCountRef.current });
      lastBackup.current = encoded;
      lastWrittenAt.current = updatedAt;
    } catch {
      setMessage('Could not keep a backup on this device. Save before closing this page.');
      if (force) throw new Error('Could not keep a backup on this device.');
    }
  }, [currentSnapshot, preciseDirty, userId]);

  const setFileStatus = useCallback((path: UploadPath, status: FileStatus) => {
    setStatuses((previous) => ({ ...previous, [path]: status }));
  }, []);

  const invalidate = useCallback(() => {
    setEligibility(undefined);
    if (!submittedRef.current && getValues('declarationAccepted')) setValue('declarationAccepted', false);
  }, [getValues, setValue]);

  const adopt = useCallback((next: ApplicationView) => {
    server.current = next;
    serverLoaded.current = true;
    activeVersion.current = next.application?.version ?? null;
    submittedRef.current = next.application?.status === 'submitted';
    const count = submittedRef.current ? next.application?.data.academics?.length ?? 0 : 0;
    savedAcademicCountRef.current = count;
    setSavedAcademicCount(count);
    setView(next);
    const data = next.application?.data ?? {};
    reset(withAccountContact(data, contact));
  }, [contact, reset]);

  useEffect(() => {
    const controller = new AbortController();
    const activeFiles = controllers.current;
    stopped.current = false;
    async function load() {
      setOnline(navigator.onLine);
      const [remote, blobs] = await Promise.allSettled([
        navigator.onLine ? requestJson<ApplicationView>('/api/application', 'GET', undefined, controller.signal) :
          Promise.reject(new Error('Offline')),
        readFiles(userId),
      ]);
      if (controller.signal.aborted || stopped.current) return;
      const backup = readBackup(userId);
      setSyncQueued(!!backup && readApplicationPreference(userId, 'sync') === '1');
      if (remote.status === 'fulfilled') adopt(remote.value);
      else if (remote.reason instanceof ApplicationRequestError && remote.reason.status === 401) setExpired(true);
      else if (navigator.onLine) setMessage('Could not load the saved application. Reload the page to try again.');
      if (blobs.status === 'rejected') setMessage('Could not open file backups on this device.');
      const saved = server.current.application;
      const savedAt = saved?.lastSavedAt ? Date.parse(saved.lastSavedAt) : 0;
      const localFiles = Object.fromEntries(Object.entries(blobs.status === 'fulfilled' ? blobs.value : {})
        .filter(([path, files]) => isCurrentApplicationFile(path) && files.length &&
          (!(submittedRef.current || backup?.submitted) || !isLockedPath(path))));
      if (backup && backup.updatedAt > savedAt && (!submittedRef.current || backup.submitted)) {
        activeVersion.current = backup.serverVersion;
        if (backup.submitted && remote.status === 'rejected') {
          submittedRef.current = true;
          const count = backup.savedAcademicCount ?? backup.values.academics?.length ?? 0;
          savedAcademicCountRef.current = count;
          setSavedAcademicCount(count);
          setView({ application: { data: {}, status: 'submitted', version: backup.serverVersion ?? 0, lastSavedAt: null } });
        }
        if (submittedRef.current) {
          reset(withAccountContact(restoreEditable(saved?.data ?? {}, { ...recoverApplicationDraft(backup.values),
            testCenter: testCentreEditable ? backup.values.testCenter : undefined }, saved ? backup.savedAcademicCount : undefined), contact));
        } else {
          reset(withAccountContact(recoverApplicationDraft(backup.values), contact));
        }
        lastBackup.current = snapshotKey(backup.values);
        lastWrittenAt.current = backup.updatedAt;
        setRestored(true);
      }
      if (remote.status === 'rejected' && !backup) reset(withAccountContact({}, contact));
      if (blobs.status === 'fulfilled') {
        const obsolete = Object.keys(blobs.value).filter(isRetiredApplicationFilePath);
        void Promise.allSettled(obsolete.map((path) => writeFiles(userId, path, []))).then((results) => {
          if (!controller.signal.aborted && results.some((result) => result.status === 'rejected')) {
            setMessage('Could not remove older file backups on this device.');
          }
        });
      }
      if (Object.keys(localFiles).length) {
        fileState.current = localFiles;
        setPending(localFiles);
        setRestored(true);
      }
      loaded.current = true;
      setReady(true);
      void prepareOfflinePage().catch(() => {});
    }
    void load();
    return () => {
      controller.abort();
      for (const task of activeFiles.values()) task.abort();
    };
  }, [adopt, contact, reset, testCentreEditable, userId]);

  useEffect(() => {
    const timer = window.setTimeout(flush, publicEnv.NEXT_PUBLIC_LOCAL_BACKUP_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [flush, pending, values, syncQueued]);

  useEffect(() => {
    function connectivity() {
      const connected = navigator.onLine;
      setOnline(connected);
      setReconnected(connected);
      if (connected) void prepareOfflinePage().catch(() => {});
      else flush();
    }
    function hide() { if (document.visibilityState === 'hidden') flush(); }
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!stopped.current && preciseDirty() &&
          (hasUnbackedFiles.current.size || snapshotKey(currentSnapshot()) !== lastBackup.current)) {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    window.addEventListener('online', connectivity);
    window.addEventListener('offline', connectivity);
    function pageHide() { flush(); }
    window.addEventListener('pagehide', pageHide);
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('online', connectivity);
      window.removeEventListener('offline', connectivity);
      window.removeEventListener('pagehide', pageHide);
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [currentSnapshot, flush, preciseDirty]);

  function showError(cause: unknown, focus = true) {
    if (cause instanceof ApplicationRequestError) {
      if (cause.status === 401) {
        flush();
        setExpired(true);
      }
      if (cause.code === 'VERSION_CONFLICT' && cause.current) setConflict(cause.current);
      applyErrors(cause.fields, focus);
    }
    return cause instanceof Error ? cause.message : 'The request could not be completed. Try again.';
  }

  function applyErrors(errors: FormFieldError[], focus: boolean) {
    for (const { path, message } of errors) {
      const field = fileAncestor(path) ?? path;
      setError(field as FieldPath<DraftValues>, { type: 'server', message });
    }
    if (focus && errors.length) setFieldAttention({ path: errors[0].path });
  }

  function uploadPolicy(path: UploadPath) {
    return path === 'documents.bundle' ? documentsPdfPolicy(config) : config;
  }

  function upload(path: UploadPath, signal: AbortSignal): Promise<FileRef[]> {
    const files = fileState.current[path] ?? [];
    const prepared = uploads.current[path] ?? [];
    if (prepared.length === files.length) return Promise.resolve(prepared);
    const inflight = uploadTasks.current.get(path);
    if (inflight) return inflight;
    setFileStatus(path, { text: 'Uploading 0%' });
    const task = (async () => {
      const refs = [...prepared];
      for (const file of files.slice(refs.length)) {
        refs.push(await uploadDocument(path, file, uploadPolicy(path).maxUploadBytes, (percent) => {
          if (!signal.aborted) setFileStatus(path, { text: 'Uploading ' + percent + '%' });
        }, signal));
      }
      signal.throwIfAborted();
      uploads.current[path] = refs;
      setFileStatus(path, { text: 'Uploaded. Save to keep your changes.' });
      return refs;
    })().finally(() => {
      if (uploadTasks.current.get(path) === task) uploadTasks.current.delete(path);
    });
    uploadTasks.current.set(path, task);
    return task;
  }

  function pick(path: UploadPath, selection: File[]) {
    if (!isCurrentApplicationFile(path) || !selection.length || operation.current || (submitted && isLockedPath(path))) return;
    const policy = uploadPolicy(path);
    const reason = selection.map((file) => pickedFileError(file, policy, path === 'personal.photo')).find(Boolean);
    if (reason) { setFileStatus(path, { text: reason, error: true }); return; }
    const count = (multiple(path) ? ((valueAtPath(getValues(), path) as FileRef[] | undefined)?.length ?? 0) +
      (fileState.current[path]?.length ?? 0) : 0) + selection.length;
    const maximum = multiple(path) ? MAX_FILES_PER_FIELD : 1;
    if (count > maximum) {
      setFileStatus(path, { text: maximum === 1 ? 'Choose one file for this field.' : 'Choose at most ' + maximum + ' files for this field.', error: true });
      return;
    }
    controllers.current.get(path)?.abort();
    uploadTasks.current.delete(path);
    const controller = new AbortController();
    controllers.current.set(path, controller);
    const { signal } = controller;
    const filesBefore = fileState.current[path] ?? [];
    clearErrors(path);
    invalidate();
    hasUnbackedFiles.current.add(path);
    setFileStatus(path, { text: selection.some((file) => file.type !== 'application/pdf') ? 'Compressing…' : 'Preparing…' });
    const task = (async () => {
      const prepared: File[] = [];
      for (const file of selection) {
        const compressed = await prepareDocument(file, {
          maxEdge: path === 'personal.photo' ? publicEnv.NEXT_PUBLIC_IMAGE_MAX_PX_PHOTO : publicEnv.NEXT_PUBLIC_IMAGE_MAX_PX_DOC,
          targetKB: publicEnv.NEXT_PUBLIC_IMAGE_TARGET_KB,
        }, signal);
        const sizeError = uploadSizeError(compressed.size, policy.maxUploadBytes);
        if (sizeError) throw new Error(sizeError);
        prepared.push(compressed);
      }
      signal.throwIfAborted();
      if (!multiple(path)) delete uploads.current[path];
      const files = multiple(path) ? [...filesBefore, ...prepared] : prepared;
      fileState.current = { ...fileState.current, [path]: files };
      setPending(fileState.current);
      setFileStatus(path, { text: '' });
      const writing = (fileWrites.current.get(path) ?? Promise.resolve()).catch(() => {})
        .then(() => writeFiles(userId, path, files));
      fileWrites.current.set(path, writing);
      await writing;
      if (!signal.aborted) hasUnbackedFiles.current.delete(path);
      flush();
    })();
    prepareTasks.current.set(path, task);
    void task.then(async () => {
      if (navigator.onLine && !signal.aborted && !operation.current) {
        await upload(path, signal);
      }
    }).catch((cause: unknown) => {
      if (!signal.aborted) setFileStatus(path, { text: showError(cause, false), error: true });
    }).finally(() => {
      if (prepareTasks.current.get(path) === task) prepareTasks.current.delete(path);
    });
  }

  function removeFile(path: UploadPath, source: 'saved' | 'pending', index: number) {
    if (operation.current || (submittedRef.current && isLockedPath(path))) return;
    if (source === 'pending') {
      controllers.current.get(path)?.abort();
      controllers.current.delete(path);
      prepareTasks.current.delete(path);
      uploadTasks.current.delete(path);
      const files = (fileState.current[path] ?? []).filter((_, position) => position !== index);
      uploads.current[path] = uploads.current[path]?.filter((_, position) => position !== index);
      fileState.current = { ...fileState.current, [path]: files };
      setPending(fileState.current);
      hasUnbackedFiles.current.add(path);
      const writing = (fileWrites.current.get(path) ?? Promise.resolve()).catch(() => {})
        .then(() => writeFiles(userId, path, files));
      fileWrites.current.set(path, writing);
      void writing.then(() => {
        if (fileWrites.current.get(path) === writing) hasUnbackedFiles.current.delete(path);
      }).catch(() => setMessage('Could not update file backups on this device.'));
    }
    if (source === 'saved' || !multiple(path)) {
      const saved = valueAtPath(getValues(), path);
      setValue(path, multiple(path) && Array.isArray(saved) ? saved.filter((_, position) => position !== index) : undefined,
        { shouldDirty: true });
    }
    clearErrors(path);
    invalidate();
    flush();
    setFileStatus(path, { text: removedMessage });
  }

  function changePosts(next: PostKey[]) {
    if (operation.current || submittedRef.current) return;
    const previous = getValues();
    const nextValues = withoutInactivePostFields({ ...previous, posts: next.length ? next : undefined }, true);
    const fields = ['technical', 'techExperience', 'atc', 'investigationExperience', 'courses',
      'additionalInformation', 'office', 'driving', 'experience'] as const;
    const dropped = fields.some((field) => snapshotKey({ [field]: previous[field] }) !== snapshotKey({ [field]: nextValues[field] }));
    if (dropped &&
      !window.confirm('Changing the selected posts will remove details that no longer apply. Continue?')) return;
    for (const field of fields) {
      setValue(field, nextValues[field], { shouldDirty: true });
    }
    if (previous.relevantQualification && !qualificationOptionsFor(next).some(({ value }) => value === previous.relevantQualification)) {
      setValue('relevantQualification', undefined, { shouldDirty: true });
      setValue('relevantQualificationOther', undefined, { shouldDirty: true });
    }
    clearErrors('technical');
    const streams = Object.fromEntries(Object.entries(previous.postLicenceStreams ?? {})
      .filter(([post]) => next.some((key) => key === post)));
    setValue('postLicenceStreams', streams, { shouldDirty: true });
    setValue('posts', nextValues.posts, { shouldDirty: true, shouldValidate: true });
    invalidate();
  }

  function changeStreams(streams: PostLicenceStreams) {
    if (operation.current || submittedRef.current) return;
    setValue('postLicenceStreams', streams, { shouldDirty: true, shouldValidate: true });
    invalidate();
  }

  async function clearLocal(all = true) {
    await Promise.allSettled(fileWrites.current.values());
    if (all) await clearBackup(userId).catch(() => {});
    else {
      await clearSavedFiles(userId, fileState.current).catch(() => {});
      clearSavedValues(userId, lastWrittenAt.current);
    }
    fileState.current = {};
    uploads.current = {};
    fileWrites.current.clear();
    hasUnbackedFiles.current.clear();
    lastBackup.current = '';
    lastWrittenAt.current = undefined;
    setPending({});
    setStatuses({});
    setRestored(false);
  }

  async function persist(mode: 'save' | 'submit', version = activeVersion.current, inDialog = false) {
    if (operation.current) throw new Error('Wait for the current save to finish.');
    if (!navigator.onLine) {
      flush();
      throw new Error('Could not save — you appear to be offline. Your changes are still on this device.');
    }
    operation.current = true;
    const controller = new AbortController();
    requestController.current = controller;
    setBusy(true);
    setMessage('');
    if (!inDialog) clearErrors();
    try {
      let input = withAccountContact(getValues(), contact);
      let academicCount = savedAcademicCountRef.current;
      const latest = conflict?.application;
      if (submitted && latest && latest.version === version) {
        input = restoreEditable(latest.data, editableValues(input, academicCount), academicCount);
        academicCount = latest.data.academics?.length ?? 0;
      } else if (submitted && !serverLoaded.current) {
        const remote = await requestJson<ApplicationView>('/api/application', 'GET', undefined, controller.signal);
        input = restoreEditable(remote.application?.data ?? {}, editableValues(input, academicCount), academicCount);
        academicCount = remote.application?.data.academics?.length ?? 0;
      }
      const active = (path: UploadPath) => isCurrentApplicationFile(path) && (!submitted || !isLockedPath(path));
      await Promise.all([...prepareTasks.current].filter(([path]) => active(path)).map(([, task]) => task));
      const pendingPaths = Object.keys(fileState.current).filter(isApplicationFilePath)
        .filter((path) => fileState.current[path]?.length && active(path));
      await Promise.all(pendingPaths.map((path) => {
        const controller = controllers.current.get(path) ?? new AbortController();
        controllers.current.set(path, controller);
        return upload(path, controller.signal).catch((cause: unknown) => {
          setFileStatus(path, { text: showError(cause, !inDialog), error: true });
          throw cause;
        });
      }));
      const current = withoutInactivePostFields(withUploads(input, uploads.current), true);
      const schema = mode === 'submit' ? submit : submitted ? draftSchema(config, savedCentre, { allowMissingStreams: true, allowRetiredFields: !input.technical?.qualifications }) : draft;
      const candidate = submitted ? { ...editableValues(current, academicCount), posts: current.posts, postLicenceStreams: current.postLicenceStreams } : current;
      const parsed = schema.safeParse(candidate);
      if (!parsed.success) {
        applyErrors(parsed.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })), !inDialog);
        throw new Error('Check the highlighted fields.');
      }
      const values = submitted ? { ...submittedPatch(current), testCenter: testCentreEditable ? current.testCenter : undefined } : parsed.data;
      const body = { values: {
        ...values,
        ...(values.personal?.photo && { personal: { ...values.personal, photo: fileIdentity(values.personal.photo) } }),
        ...(values.documents?.bundle && { documents: { ...values.documents, bundle: fileIdentity(values.documents.bundle) } }),
      }, version };
      if (mode === 'submit') {
        await requestJson('/api/application/submit', 'POST', body, controller.signal);
        stopped.current = true;
        await clearLocal();
        router.push('/voucher');
      } else {
        const saved = await requestJson<ApplicationView>(submitted ? '/api/application' : '/api/application/draft',
          submitted ? 'PATCH' : 'PUT', body, controller.signal);
        // Resetting the form schedules a backup. Pause writes until the saved file blobs are removed.
        stopped.current = true;
        try {
          adopt(saved);
          await clearLocal(false);
        } finally {
          stopped.current = false;
        }
        setConflict(undefined);
        setReconnected(false);
        setSyncQueued(false);
        try { writeApplicationPreference(userId, 'sync', null); } catch {}
      }
    } catch (cause) {
      flush();
      throw new Error(showError(cause, !inDialog));
    } finally {
      operation.current = false;
      requestController.current = null;
      setBusy(false);
    }
  }

  async function discardLocal(next?: ApplicationView) {
    if (!next && !serverLoaded.current) {
      try { next = await requestJson<ApplicationView>('/api/application'); }
      catch (cause) { setMessage(showError(cause)); return; }
    }
    for (const controller of controllers.current.values()) controller.abort();
    stopped.current = true;
    await Promise.allSettled(prepareTasks.current.values());
    await clearLocal();
    setSyncQueued(false);
    try { writeApplicationPreference(userId, 'sync', null); } catch {}
    adopt(next ?? server.current);
    invalidate();
    setConflict(undefined);
    setMessage('');
    stopped.current = false;
  }

  function currentWithPendingFiles() {
    const eligibleFiles = Object.fromEntries(Object.entries(fileState.current).flatMap(([path, files]) => {
      if (!files?.length) return [];
      return [[path, files.map((file) => fileRefShape.parse({
        key: 'pending', bytes: file.size, originalFilename: file.name, contentType: file.type,
      }))]];
    }));
    return withoutInactivePostFields(withUploads(getValues(), eligibleFiles), true);
  }

  const reviewValues = currentWithPendingFiles();
  const firstIncomplete: ApplicationStep = submitted ? 'review' : ready ?
    activeSteps(reviewValues.posts ?? []).find((step) => step !== 'review' && !pages[step].safeParse(reviewValues).success) ?? 'review' : 'personal';

  async function saveAndContinue(step: EditableStep) {
    if (operation.current || expired) return false;
    try {
      if (!submitted) {
        setMessage('');
        clearErrors();
        await Promise.all([...prepareTasks.current].filter(([path]) => stepForField(path) === step).map(([, task]) => task));
        const result = pages[step].safeParse(currentWithPendingFiles());
        if (!result.success) {
          applyErrors(result.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })), true);
          return false;
        }
        if (!navigator.onLine) {
          flush(true);
          writeApplicationPreference(userId, 'sync', '1');
          setSyncQueued(true);
          return true;
        }
      }
      await persist('save');
      return true;
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Your application could not be saved.');
      return false;
    }
  }

  const syncOfflineSave = useEffectEvent(async () => {
    if (operation.current || !navigator.onLine) return;
    try { await persist('save'); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Your application could not be synced.'); }
  });

  useEffect(() => {
    if (!ready || !online || !syncQueued || expired) return;
    const timer = window.setTimeout(() => void syncOfflineSave(), 0);
    return () => window.clearTimeout(timer);
  }, [ready, online, syncQueued, expired]);

  function check() {
    clearErrors();
    const complete = currentWithPendingFiles();
    const draftResult = draft.safeParse(complete);
    const submitResult = submit.safeParse({ ...complete, declarationAccepted: true });
    const result = checkEligibility(draftResult.success ? draftResult.data : complete, config);
    const issues = (draftResult.success ? [] : draftResult.error.issues).map(({ path, message }) => ({ path: path.join('.'), message }));
    if (issues.length) {
      applyErrors(issues, false);
      const messages = result.status === 'not_eligible' ? result.fails : result.incomplete;
      messages.push(...issues.filter((issue) => !messages.some((item) => item.path === issue.path)));
      if (result.status !== 'not_eligible') result.status = 'incomplete';
    } else if (!submitResult.success && result.status.startsWith('eligible')) {
      result.incomplete.push(...submitResult.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })));
      result.status = 'incomplete';
    }
    setEligibility(result);
  }

  useEffect(() => registerLogoutGuard((trigger) => {
    if (!operation.current && !preciseDirty()) return false;
    setDialogError('');
    setDialog(trigger);
    return true;
  }), [preciseDirty]);

  useEffect(() => registerLogoutCleanup(async () => {
    stopped.current = true;
    loaded.current = false;
    requestController.current?.abort();
    for (const controller of controllers.current.values()) controller.abort();
    await Promise.allSettled(prepareTasks.current.values());
    await Promise.allSettled(fileWrites.current.values());
    reset({});
    setPending({});
  }), [reset]);

  function closeDialog() {
    const trigger = dialog;
    setDialog(undefined);
    requestAnimationFrame(() => trigger?.focus());
  }

  async function logOutFromDialog(save: boolean) {
    setDialogBusy(true);
    setDialogError('');
    try {
      if (save) await persist('save', activeVersion.current, true);
      await logout();
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : 'Could not log out. Try again.');
    } finally {
      setDialogBusy(false);
    }
  }

  const savedTime = view.application?.lastSavedAt;
  const status = busy ? 'Saving…' : syncQueued && !online ?
    'Saved on this device. It will be saved to the server when you are back online.' : !online ? 'You are offline — changes are kept on this device' :
    reconnected ? 'You are back online — tap Save to store your changes' :
    savedTime && !preciseDirty() ? 'Saved at ' + new Intl.DateTimeFormat('en-PK', {
      hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi',
    }).format(new Date(savedTime)).toUpperCase() : 'Not saved yet — your changes are kept on this device';

  return {
    form, values, ready, busy, submitted, submittedFee, submittedFeeRate, savedAcademicCount, testCentreEditable, expired, restored, error, conflict, eligibility, pending, statuses, dialog,
    dialogError, dialogBusy, status, invalidate, pick, removeFile, changePosts, changeStreams, check, closeDialog, logOutFromDialog,
    save: (version?: number | null) => void persist('save', version).catch((cause: Error) => setMessage(cause.message)),
    submit: () => void persist('submit').catch((cause: Error) => setMessage(cause.message)),
    discardLocal, firstIncomplete, saveAndContinue, flush, reviewValues, fieldAttention,
  };
}
