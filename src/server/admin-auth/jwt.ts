import 'server-only';
import { createHmac } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { loadAdminAuthEnv } from '@/lib/env';

const audience = 'basip-admin';
const key = (secret: string) => new TextEncoder().encode(secret);
const claimsSchema = z.object({
  sub: z.uuid(), email: z.email(), kind: z.literal('admin'), must_change: z.boolean(),
  revision: z.string(), iat: z.number().int(), exp: z.number().int(),
});

export function passwordRevision(hash: string, secret: string) {
  return createHmac('sha256', secret).update('admin-password:').update(hash).digest('base64url');
}

export function signAdminToken(
  account: { id: string; email: string; passwordHash: string }, mustChange: boolean, settings = loadAdminAuthEnv(),
) {
  const now = Math.floor(Date.now() / 1_000);
  return new SignJWT({
    email: account.email, kind: 'admin', must_change: mustChange,
    revision: passwordRevision(account.passwordHash, settings.ADMIN_JWT_SECRET),
  }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setIssuer(audience).setAudience(audience)
    .setSubject(account.id).setIssuedAt(now).setExpirationTime(now + settings.ADMIN_JWT_EXPIRES_IN)
    .sign(key(settings.ADMIN_JWT_SECRET));
}

export async function verifyAdminToken(token: string, settings = loadAdminAuthEnv()) {
  try {
    const { payload } = await jwtVerify(token, key(settings.ADMIN_JWT_SECRET), {
      algorithms: ['HS256'], issuer: audience, audience, typ: 'JWT',
    });
    return claimsSchema.safeParse(payload).data ?? null;
  } catch {
    return null;
  }
}
