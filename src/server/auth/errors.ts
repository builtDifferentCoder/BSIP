import 'server-only';

export class RouteError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers?: HeadersInit,
    readonly details?: { fields?: { path: string; message: string }[]; current?: unknown },
  ) {
    super(message);
  }
}
