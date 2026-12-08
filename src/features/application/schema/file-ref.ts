import { z } from 'zod';
import type { FilePolicy } from '../config';

export const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' } as const;
export const contentTypeSchema = z.enum(['image/jpeg', 'image/png', 'application/pdf']);
export type FileContentType = z.infer<typeof contentTypeSchema>;

export function contentTypeForExtension(extension: string) {
  switch (extension.toLowerCase().replace(/^\./, '')) {
    case 'jpg':
    case 'jpeg': return 'image/jpeg';
    case 'png': return 'image/png';
    case 'pdf': return 'application/pdf';
  }
}

export const fileIdentitySchema = z.strictObject({
  key: z.string().trim().min(1).max(1024),
  originalFilename: z.string().trim().min(1).max(255),
});

export const fileRefShape = fileIdentitySchema.extend({
  bytes: z.number().int().positive(),
  contentType: contentTypeSchema,
});

export const fileRefViewSchema = fileRefShape.extend({
  viewUrl: z.url({ protocol: /^https$/ }).optional(),
  storageLegacy: z.boolean().optional(),
});
export type FileRef = z.output<typeof fileRefShape> & { viewUrl?: string; storageLegacy?: boolean };
export type LocalFile = { file: File };
export type BrowserFile = FileRef | LocalFile;
export const fileMovingMessage = 'File is being moved — check back later';

export function fileIdentity({ key, originalFilename }: FileRef) {
  return { key, originalFilename };
}

export function fileRefSchema(policy: FilePolicy, fieldFormats = ['jpg', 'jpeg', 'png', 'pdf']) {
  const allowed = policy.allowedUploadTypes.map(contentTypeForExtension);
  const allowedForField = fieldFormats.map(contentTypeForExtension);
  return fileRefViewSchema.superRefine((file, ctx) => {
    if (!allowed.includes(file.contentType) || !allowedForField.includes(file.contentType)) {
      ctx.addIssue({ code: 'custom', path: ['contentType'], message: 'Choose an accepted file format.' });
    }
    if (file.bytes > policy.maxUploadBytes) {
      ctx.addIssue({ code: 'custom', path: ['bytes'], message: 'Choose a file within the upload size limit.' });
    }
  }).transform(({ key, originalFilename, bytes, contentType }) => ({ key, originalFilename, bytes, contentType }));
}
