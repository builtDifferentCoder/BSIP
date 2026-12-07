import { publicEnv } from '@/lib/env';

export type EligibilityConfig = {
  today: string;
  closingDate?: string;
  ageMin: number;
  ageMax: number;
};

export type FilePolicy = {
  maxUploadBytes: number;
  documentsPdfMaxBytes?: number;
  allowedUploadTypes: readonly string[];
};

export function documentsPdfPolicy(policy: Pick<FilePolicy, 'documentsPdfMaxBytes'>): FilePolicy {
  return { allowedUploadTypes: ['.pdf'], maxUploadBytes: policy.documentsPdfMaxBytes ??
    Math.floor(publicEnv.NEXT_PUBLIC_DOCUMENTS_PDF_MAX_MB * 1024 * 1024) };
}

export type ApplicationConfig = EligibilityConfig & FilePolicy & {
  feePerPost: number;
  recruitmentYear: number;
};
