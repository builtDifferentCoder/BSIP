import 'server-only';
import { z } from 'zod';
import { publicEnv } from '@/lib/env';
import type { AdminSession } from '@/features/admin/auth';
import { requireAdmin } from '../admin-auth/session';
import type { AuthError, SessionUser } from '@/features/auth/types';
import { RouteError } from './errors';
import { requireUser } from './session';

type Access = 'public' | 'user' | 'admin';

function errorResponse(status: number, error: AuthError, headers?: HeadersInit, current?: unknown) {
  return Response.json({ error, current }, { status, headers: { 'Cache-Control': 'no-store', ...Object.fromEntries(new Headers(headers)) } });
}

type RouteUser<A extends Access> = A extends 'public' ? null : A extends 'admin' ? AdminSession : SessionUser;

export function withRoute<T = undefined, A extends Access = Access>(
  handler: (context: { request: Request; input: T; user: RouteUser<A> }) => Promise<Response>,
  options: { auth: A; mutating?: boolean; schema?: z.ZodType<T>; unexpectedErrorMessage?: string },
) {
  return async function route(request: Request) {
    try {
      const admin = options.auth === 'admin' ? await requireAdmin() : null;
      if (options.mutating && request.headers.get('origin') !== new URL(publicEnv.NEXT_PUBLIC_APP_URL).origin) {
        throw new RouteError(403, 'INVALID_ORIGIN', 'This request must come from the BASIP portal.');
      }
      const user = options.auth === 'user' ? await requireUser() : admin;
      let input: T;
      if (options.schema) {
        let json: unknown;
        try { json = await request.json(); } catch {
          throw new RouteError(400, 'INVALID_JSON', 'Send a valid JSON request.');
        }
        const parsed = options.schema.safeParse(json);
        if (!parsed.success) {
          return errorResponse(422, {
            code: 'VALIDATION_ERROR', message: 'Check the highlighted fields.',
            fields: parsed.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
          });
        }
        input = parsed.data;
      } else input = undefined as T;

      const response = await handler({ request, input, user: user as RouteUser<A> });
      response.headers.set('Cache-Control', 'no-store');
      return response;
    } catch (error) {
      if (error instanceof RouteError) {
        return errorResponse(error.status, { code: error.code, message: error.message, fields: error.details?.fields },
          error.headers, error.details?.current);
      }
      if (options.unexpectedErrorMessage) console.error(options.unexpectedErrorMessage);
      return errorResponse(500, { code: 'INTERNAL_ERROR', message: 'The request could not be completed. Try again.' });
    }
  };
}
