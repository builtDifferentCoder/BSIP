import { RouteError } from '../auth/errors';

const indexed = '(?:0|[1-9]\\d?)';
const singleFields = new RegExp(
  '^(?:personal\\.(?:photo|cnicFront|cnicBack|domicileScan)|academics\\.' + indexed +
  '\\.certificate|technical\\.(?:certificate|pcaa\\.(?:photo|validUptoPhoto))|techExperience\\.orgs\\.[0-3]\\.certificate' +
  '|atc\\.certificate|investigationExperience\\.[0-2]\\.certificate|courses\\.[0-8]\\.certificate' +
  '|office\\.[0-9]\\.certificate|driving\\.(?:front|back))$',
);
const multiFields = new Set(['documents.degrees', 'documents.experience']);

export function fileField(path: string) {
  if (path === 'receipt') return { multiple: false, photo: false, kind: 'receipt' as const };
  if (multiFields.has(path)) return { multiple: true, photo: false, kind: 'application' as const };
  if (singleFields.test(path)) return { multiple: false, photo: path === 'personal.photo', kind: 'application' as const };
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
