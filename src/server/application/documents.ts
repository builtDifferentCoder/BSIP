import { MAX_FILES_PER_FIELD } from '@/features/application/schema/file-fields';
import type { DraftValues } from '@/features/application/schema/draft';
import type { FileRef } from '@/features/application/schema/file-ref';
import { fileRefShape } from '@/features/application/schema/file-ref';
import type { ApplicationDocument } from '../db/schema';
import { fileField } from './file-fields';

export type DocumentSlot = { fieldPath: string; position: number; file: FileRef };

export function toFileRef(row: ApplicationDocument): FileRef {
  return fileRefShape.parse({
    publicId: row.cloudinaryPublicId, secureUrl: row.secureUrl, format: row.format,
    bytes: row.bytes, originalFilename: row.originalFilename, resourceType: row.resourceType,
  });
}

export function splitDocuments(values: DraftValues) {
  const documents: DocumentSlot[] = [];

  function visit(value: unknown, path: string): unknown {
    if (value === undefined || value === null) return value;
    const field = fileField(path);
    if (field?.kind === 'application') {
      const files = field.multiple && Array.isArray(value) ? value : [value];
      files.forEach((file, position) => {
        documents.push({ fieldPath: path, position, file: fileRefShape.parse(file) });
      });
      return undefined;
    }

    if (Array.isArray(value)) return value.map((item, index) => visit(item, `${path}.${index}`));
    if (typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).flatMap(([key, child]) => {
      const mapped = visit(child, path ? `${path}.${key}` : key);
      return mapped === undefined ? [] : [[key, mapped]];
    }));
  }

  return { data: visit(values, '') as Record<string, unknown>, documents };
}

type Container = Record<string, unknown> | unknown[];

function setFile(root: Container, parts: string[], file: FileRef) {
  let parent = root;
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    const key = Array.isArray(parent) ? Number(part) : part;
    const container = parent as Record<PropertyKey, unknown>;
    if (index === parts.length - 1) {
      container[key] = file;
      return;
    }
    const next = container[key];
    if (!next || typeof next !== 'object') container[key] = /^\d+$/.test(parts[index + 1]) ? [] : {};
    parent = container[key] as Container;
  }
}

export function withDocuments(data: Record<string, unknown>, documents: readonly DocumentSlot[]) {
  const values = structuredClone(data);
  for (const { fieldPath, position, file } of documents) {
    const field = fileField(fieldPath);
    if (!field || field.kind !== 'application' || position < 0 || position >= MAX_FILES_PER_FIELD) continue;
    const path = field.multiple ? fieldPath + '.' + position : fieldPath;
    setFile(values, path.split('.'), file);
  }
  return values;
}

export function documentSlot(row: Pick<DocumentSlot, 'fieldPath' | 'position'>) {
  return row.fieldPath + ':' + row.position;
}
