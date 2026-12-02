import { z } from 'zod';
import type { FilePolicy } from '../config';

const formats = ['jpg', 'jpeg', 'png', 'pdf'] as const;

export const fileRefShape = z.strictObject({
  publicId: z.string().trim().min(1).max(255),
  secureUrl: z.string().trim().max(2048).pipe(z.url({ protocol: /^https$/ })),
  format: z.enum(formats),
  bytes: z.number().int().positive(),
  originalFilename: z.string().trim().min(1).max(255),
  resourceType: z.enum(['image', 'raw']),
});

export type FileRef = z.output<typeof fileRefShape>;
export type LocalFile = { file: File };
export type BrowserFile = FileRef | LocalFile;

function canonicalFormat(format: string) {
  const extension = format.toLowerCase().replace(/^\./, '');
  return extension === 'jpeg' ? 'jpg' : extension;
}

export function fileRefSchema(policy: FilePolicy, fieldFormats: readonly string[] = formats) {
  const allowed = policy.allowedUploadTypes.map(canonicalFormat);
  const allowedForField = fieldFormats.map(canonicalFormat);
  return fileRefShape.superRefine((file, ctx) => {
    const format = canonicalFormat(file.format);
    if (!allowed.includes(format) || !allowedForField.includes(format)) {
      ctx.addIssue({ code: 'custom', path: ['format'], message: 'Choose an accepted file format.' });
    }
    if (file.bytes > policy.maxUploadBytes) {
      ctx.addIssue({ code: 'custom', path: ['bytes'], message: 'Choose a file within the upload size limit.' });
    }
  });
}
