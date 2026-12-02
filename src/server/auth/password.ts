import 'server-only';
import { compare, hash } from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { loadAuthEnv } from '@/lib/env';

const fallback = new Map<number, Promise<string>>();

export function hashPassword(password: string, rounds = loadAuthEnv().BCRYPT_ROUNDS) {
  return hash(password, rounds);
}

export async function verifyPassword(password: string, stored: string | undefined, rounds: number) {
  let dummy = fallback.get(rounds);
  if (!dummy) {
    dummy = hashPassword(randomBytes(32).toString('base64url'), rounds);
    fallback.set(rounds, dummy);
  }
  const placeholder = await dummy;
  const matches = await compare(password, stored ?? placeholder);
  return Boolean(stored) && matches;
}
