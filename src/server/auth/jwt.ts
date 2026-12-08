import 'server-only';
import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { loadAuthEnv, publicEnv } from '@/lib/env';
import type { SessionUser } from '@/features/auth/types';

const claimsSchema = z.object({
  sub: z.uuid(), email: z.email(), role: z.literal('user'),
  tv: z.number().int().nonnegative().default(0),
  iat: z.number().int(), exp: z.number().int(),
});
const name = publicEnv.NEXT_PUBLIC_APP_NAME;
const encoder = new TextEncoder();

export async function signSessionToken(user: SessionUser, settings = loadAuthEnv(), tokenVersion = 0) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ email: user.email, role: user.role, tv: tokenVersion })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(user.id).setIssuer(name).setAudience(name)
    .setIssuedAt(now).setExpirationTime(now + settings.JWT_EXPIRES_IN)
    .sign(encoder.encode(settings.JWT_SECRET));
}

export async function verifySessionToken(token: string) {
  const { JWT_SECRET } = loadAuthEnv();
  try {
    const { payload } = await jwtVerify(token, encoder.encode(JWT_SECRET), {
      algorithms: ['HS256'], issuer: name, audience: name, typ: 'JWT',
    });
    return claimsSchema.safeParse(payload).data ?? null;
  } catch {
    return null;
  }
}
