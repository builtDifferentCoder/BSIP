import 'server-only';
import { z } from 'zod';
import { RouteError } from '../auth/errors';

export function adminRouteId(request: Request, fromEnd = 1) {
  const id = z.uuid().safeParse(new URL(request.url).pathname.split('/').filter(Boolean).at(-fromEnd));
  if (!id.success) throw new RouteError(404, 'NOT_FOUND', 'This record could not be found.');
  return id.data;
}
