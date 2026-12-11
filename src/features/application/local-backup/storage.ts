import { createStore, del, delMany, get, getMany, keys, set } from 'idb-keyval';
import type { DraftValues } from '../schema/draft';
import { clearOfflinePage } from './offline';

export type PendingFiles = Record<string, File[]>;
export type Backup = {
  userId: string;
  values: DraftValues;
  updatedAt: number;
  serverVersion: number | null;
  submitted: boolean;
  savedAcademicCount?: number;
};

export function readApplicationPreference(userId: string, key: 'step' | 'sync') {
  try { return localStorage.getItem('basip:' + key + ':' + userId); }
  catch { return null; }
}

export function writeApplicationPreference(userId: string, key: 'step' | 'sync', value: string | null) {
  const storageKey = 'basip:' + key + ':' + userId;
  if (value === null) localStorage.removeItem(storageKey);
  else localStorage.setItem(storageKey, value);
}

const draftKey = (userId: string) => 'basip:draft:' + userId;
const filePrefix = (userId: string) => 'basip:files:' + userId + ':';
const fileStore = createStore('basip-application', 'files');

export function readBackup(userId: string): Backup | null {
  try {
    const raw = localStorage.getItem(draftKey(userId));
    const value: Backup | null = raw ? JSON.parse(raw) : null;
    return value?.userId === userId && value.values && Number.isFinite(value.updatedAt) ? value : null;
  } catch {
    return null;
  }
}

export function writeBackup(backup: Backup) {
  localStorage.setItem(draftKey(backup.userId), JSON.stringify(backup));
}

export async function readFiles(userId: string): Promise<PendingFiles> {
  const prefix = filePrefix(userId);
  const matching = (await keys(fileStore)).filter((key): key is string => typeof key === 'string' && key.startsWith(prefix));
  const files = await getMany<File[]>(matching, fileStore);
  return Object.fromEntries(matching.map((key, index) => [key.slice(prefix.length), files[index] ?? []]));
}

export function writeFiles(userId: string, path: string, files: File[]) {
  const key = filePrefix(userId) + path;
  return files.length ? set(key, files, fileStore) : del(key, fileStore);
}

export async function readPickedFiles(userId: string, path: string) {
  return await get<File[]>(filePrefix(userId) + path, fileStore) ?? [];
}

export async function clearBackup(userId: string) {
  await clearFiles(filePrefix(userId));
  localStorage.removeItem(draftKey(userId));
}

export function clearSavedValues(userId: string, updatedAt: number | undefined) {
  if (updatedAt !== undefined && readBackup(userId)?.updatedAt === updatedAt) localStorage.removeItem(draftKey(userId));
}

export async function clearSavedFiles(userId: string, saved: PendingFiles) {
  const entries = Object.entries(saved);
  if (!entries.length) return;
  await fileStore('readwrite', (store) => new Promise<void>((resolve, reject) => {
    store.transaction.oncomplete = () => resolve();
    store.transaction.onabort = () => reject(store.transaction.error);
    for (const [path, files] of entries) {
      const key = filePrefix(userId) + path;
      const request = store.get(key);
      request.onsuccess = () => {
        const current = request.result as File[] | undefined;
        if (current?.length === files.length && current.every((file, index) =>
          file.name === files[index].name && file.size === files[index].size && file.lastModified === files[index].lastModified)) {
          store.delete(key);
        }
      };
    }
  }));
}

async function clearFiles(prefix: string) {
  const matching = (await keys(fileStore)).filter((key) => typeof key === 'string' && key.startsWith(prefix));
  if (matching.length) await delMany(matching, fileStore);
}

export async function clearAllApplicationBackups() {
  const storageKeys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
  storageKeys.forEach((key) => { if (key?.startsWith('basip:')) localStorage.removeItem(key); });
  await Promise.all([
    clearFiles('basip:files:'),
    clearOfflinePage(),
  ]);
}
