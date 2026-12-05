import { RouteError } from '../auth/errors';
import { isApplicationFilePath, isMultipleApplicationFile, legacyLicenceCertificateIndex } from '@/features/application/schema/file-fields';

export function fileField(path: string) {
  if (path === 'receipt') return { multiple: false, photo: false, kind: 'receipt' as const };
  if (isApplicationFilePath(path) || (!path.includes('[') && legacyLicenceCertificateIndex(path) !== undefined)) return {
    multiple: isMultipleApplicationFile(path), photo: path === 'personal.photo', kind: 'application' as const,
  };
  return null;
}

export function fileSlug(path: string) {
  return path.replaceAll('.', '-');
}

export function uploadFormat(fileName: string, fileType: string) {
  const extension = fileName.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
  const variants: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', pdf: 'application/pdf' };
  if (!extension || !Object.hasOwn(variants, extension) || variants[extension] !== fileType.toLowerCase()) {
    throw new RouteError(422, 'INVALID_FILE', 'Choose a JPG, PNG or PDF with a matching file type.');
  }
  return extension === 'jpeg' ? 'jpg' : extension;
}
