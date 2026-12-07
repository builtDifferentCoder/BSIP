import { visibleBlocks } from './logic/derive';
import type { PostKey } from './data/posts';
import type { DraftValues } from './schema/draft';

export const editableSteps = ['personal', 'posts', 'requirements', 'investigation', 'documents'] as const;
export const applicationSteps = [...editableSteps, 'review'] as const;
export type EditableStep = typeof editableSteps[number];
export type ApplicationStep = typeof applicationSteps[number];

export const stepTitles: Record<ApplicationStep, string> = {
  personal: 'Personal Information',
  posts: 'Posts Applied For',
  requirements: 'Post-Specific Requirements',
  investigation: 'Aircraft Investigation Qualification & Experience',
  documents: 'Mandatory / Additional documents to be uploaded',
  review: 'Review',
};

export const stepFields = {
  personal: ['personal'],
  posts: ['posts', 'postLicenceStreams', 'testCenter'],
  requirements: ['relevantQualification', 'relevantQualificationOther', 'academics', 'technical',
    'techExperience', 'atc', 'courses', 'additionalInformation',
    'office', 'driving', 'experience'],
  investigation: ['investigationExperience'],
  documents: ['documents'],
} as const satisfies Record<EditableStep, readonly (keyof DraftValues)[]>;

export function activeSteps(posts: readonly PostKey[]) {
  return applicationSteps.filter((step) => step !== 'investigation' || visibleBlocks(posts).technical);
}

export function parseStep(value: string | null | undefined): ApplicationStep | undefined {
  return applicationSteps.find((step) => step === value);
}

export function stepForField(path: string): ApplicationStep {
  const root = path.split('.')[0];
  return editableSteps.find((step) => stepFields[step].some((field) => field === root)) ?? 'review';
}

export function applicationStepPath(step: ApplicationStep) {
  return '/apply/' + step;
}
