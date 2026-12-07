import type { DraftValues } from './schema/draft';

export type FormFieldError = { path: string; message: string };
export type ApplicationView = {
  application: {
    data: DraftValues;
    version: number;
    feeTotal?: number | null;
    feePerPost?: number | null;
    status: 'draft' | 'submitted';
    lastSavedAt: string | null;
  } | null;
};

export class ApplicationRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: FormFieldError[] = [],
    readonly current?: ApplicationView,
  ) { super(message); }
}

export async function requestJson<T>(
  path: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' = 'GET', data?: object, signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(path, {
    method, signal, cache: 'no-store',
    ...(data && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApplicationRequestError(response.status, body?.error?.code ?? '',
      body?.error?.message ?? 'The request could not be completed. Try again.', body?.error?.fields, body?.current);
  }
  return response.json();
}
