export type EligibilityConfig = {
  today: string;
  closingDate?: string;
  ageMin: number;
  ageMax: number;
};

export type FilePolicy = {
  maxUploadBytes: number;
  allowedUploadTypes: readonly string[];
};

export type ApplicationConfig = EligibilityConfig & FilePolicy & {
  feePerPost: number;
  recruitmentYear: number;
};
