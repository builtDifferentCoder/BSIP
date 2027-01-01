import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { SignJWT } from 'jose';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { POST as adminLogin } from '@/app/api/admin/auth/login/route';
import { GET as adminMe } from '@/app/api/admin/auth/me/route';
import { POST as login } from '@/app/api/auth/login/route';
import { GET as me } from '@/app/api/auth/me/route';
import { POST as reset } from '@/app/api/auth/password/reset/route';
import { POST as verify } from '@/app/api/auth/password/verify/route';
import { POST as signup } from '@/app/api/auth/signup/route';
import { adminCookieName, authCookieName, loadPasswordResetEnv, publicEnv } from '@/lib/env';
import * as schema from '../../db/schema';
import { migrateTemporaryPostgres } from '../../db/temporary-postgres.test-support';
import { verifySessionToken } from '../jwt';
import { hashPassword } from '../password';

const cookies = vi.hoisted(() => new Map<string, string>());
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => ({ value: cookies.get(name) }),
    set: (name: string, value: string) => cookies.set(name, value),
  }),
}));
vi.mock('@/server/db/connection', () => ({ createDatabase: () => ({ db }) }));

const pg = new PGlite();
const db = drizzle(pg, { schema });
const cnic = '3520212345671';
const mobile = '03001234567';
const original = 'Original123';
const replacement = 'Replacement456';
const secret = 'synthetic-candidate-session-key-for-password-reset';
const resetCookie = 'basip_test_reset';
const origin = new URL(publicEnv.NEXT_PUBLIC_APP_URL).origin;
const mismatch = { error: { code: 'IDENTITY_MISMATCH', message: 'The CNIC and mobile number do not match our records.' } };
const expired = { error: { code: 'RESET_EXPIRED', message: 'Your reset session has expired. Please verify your CNIC and mobile number again.' } };

beforeAll(() => migrateTemporaryPostgres(pg), 60_000);
afterAll(() => pg.close());
beforeEach(async () => {
  vi.stubEnv('CANDIDATE_REGISTRATION_OPEN', 'true');
  await pg.exec('TRUNCATE password_reset_attempts, users, login_attempts, admins, admin_login_attempts CASCADE');
  cookies.clear();
  for (const [key, value] of Object.entries({
    DATABASE_URL: 'postgresql://fixture:fixture@isolated.example.invalid/basip',
    JWT_SECRET: secret, ADMIN_JWT_SECRET: 'separate-synthetic-admin-session-key-for-tests',
    BCRYPT_ROUNDS: '4', VERCEL: '1',
    PASSWORD_RESET_TOKEN_TTL_MINUTES: '10', PASSWORD_RESET_WINDOW_MINUTES: '60',
    PASSWORD_RESET_MAX_PER_CNIC: '2', PASSWORD_RESET_MAX_PER_IP: '3', PASSWORD_RESET_COOKIE_NAME: resetCookie,
  })) vi.stubEnv(key, value);
});
afterEach(() => vi.unstubAllEnvs());

function post(path: string, body: object, ip = '192.0.2.10', requestOrigin = origin) {
  return new Request(origin + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: requestOrigin, 'x-vercel-forwarded-for': ip },
    body: JSON.stringify(body),
  });
}

const identity = (body = { cnic, mobile }, ip?: string) => verify(post('/api/auth/password/verify', body, ip));
const redeem = (password = replacement, confirmPassword = password) =>
  reset(post('/api/auth/password/reset', { password, confirmPassword }));
const signIn = (password: string, ip?: string) => login(post('/api/auth/login', { cnic, password }, ip));

async function candidate() {
  const response = await signup(post('/api/auth/signup', {
    fullName: 'Candidate Fixture', email: 'candidate@example.invalid', cnic, mobile, password: original, confirmPassword: original,
  }));
  expect(response.status).toBe(201);
  return (await response.json() as { user: { id: string } }).user.id;
}

async function issue(body?: { cnic: string; mobile: string }, ip?: string) {
  const response = await identity(body, ip);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
  const header = response.headers.get('set-cookie') ?? '';
  const token = new RegExp('^' + resetCookie + '=([A-Za-z0-9_-]{43});').exec(header)?.[1];
  expect(token).toBeDefined();
  expect(token).toBeTruthy();
  cookies.set(resetCookie, token ?? '');
  return { token: token ?? '', header };
}

it('uses the optional reset defaults', () => {
  for (const key of Object.keys(loadPasswordResetEnv())) vi.stubEnv(key, undefined);
  expect(loadPasswordResetEnv()).toEqual({
    PASSWORD_RESET_TOKEN_TTL_MINUTES: 10, PASSWORD_RESET_MAX_PER_CNIC: 5, PASSWORD_RESET_MAX_PER_IP: 20,
    PASSWORD_RESET_WINDOW_MINUTES: 60, PASSWORD_RESET_COOKIE_NAME: 'basip_reset',
  });
});

it('normalizes CNIC and mobile, sets a scoped HttpOnly cookie and stores only the token digest', async () => {
  const userId = await candidate();
  vi.stubEnv('NODE_ENV', 'production');
  const { token, header } = await issue({ cnic: '35202- 1234567-1', mobile: '+92 300-1234567' });
  expect(header).toContain('HttpOnly');
  expect(header).toContain('Secure');
  expect(header).toMatch(/SameSite=Strict/i);
  expect(header).toContain('Path=/api/auth/password');
  expect(header).toContain('Max-Age=600');
  const [row] = await db.select().from(schema.passwordResetTokens);
  expect(row).toMatchObject({
    userId, tokenHash: createHash('sha256').update(token).digest('hex'), usedAt: null, requestIp: '192.0.2.10',
  });
  expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeCloseTo(600_000, -3);
  expect(await db.select({ succeeded: schema.passwordResetAttempts.succeeded }).from(schema.passwordResetAttempts))
    .toEqual([{ succeeded: true }]);
});

it('returns the identical response for a wrong mobile, unknown CNIC, and an account without a mobile', async () => {
  const id = await candidate();
  const wrong = await identity({ cnic, mobile: '03009999999' });
  const unknown = await identity({ cnic: '3520212345672', mobile });
  await db.update(schema.users).set({ mobile: null }).where(eq(schema.users.id, id));
  const missing = await identity();
  for (const response of [wrong, unknown, missing]) {
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(mismatch);
    expect(response.headers.has('set-cookie')).toBe(false);
  }
  expect(await db.select().from(schema.passwordResetAttempts)).toHaveLength(3);
  expect(await db.select().from(schema.passwordResetTokens)).toHaveLength(0);
});

it('enforces the failed CNIC limit across IPs and the total IP limit across CNICs', async () => {
  await candidate();
  const wrong = { cnic, mobile: '03009999999' };
  expect((await identity(wrong, '192.0.2.1')).status).toBe(400);
  expect((await identity(wrong, '192.0.2.2')).status).toBe(400);
  const blocked = await identity({ cnic, mobile }, '192.0.2.3');
  expect(blocked.status).toBe(429);
  expect(await blocked.json()).toEqual({ error: { code: 'RESET_THROTTLED', message: 'Too many attempts. Please try again later.' } });
  for (const digit of [2, 3, 4]) {
    expect((await identity({ cnic: '352021234567' + digit, mobile })).status).toBe(400);
  }
  expect((await identity({ cnic: '3520212345675', mobile })).status).toBe(429);
  const attempts = await db.select().from(schema.passwordResetAttempts);
  expect(attempts).toHaveLength(7);
  expect(attempts.filter(({ throttled }) => throttled)).toHaveLength(2);
});

it('counts successful verifications against the IP limit and revokes older unused tokens', async () => {
  await candidate();
  const { token: older } = await issue();
  await issue();
  await issue();
  expect((await identity()).status).toBe(429);
  cookies.set(resetCookie, older);
  expect((await redeem()).status).toBe(400);
  expect((await db.select().from(schema.passwordResetTokens)).filter(({ usedAt }) => usedAt === null)).toHaveLength(1);
});

it('checks Origin on both public routes before making writes', async () => {
  expect((await verify(post('/api/auth/password/verify', { cnic, mobile }, undefined, 'https://elsewhere.example'))).status).toBe(403);
  expect((await reset(post('/api/auth/password/reset', { password: replacement, confirmPassword: replacement },
    undefined, 'https://elsewhere.example'))).status).toBe(403);
  expect(await db.select().from(schema.passwordResetAttempts)).toHaveLength(0);
});

it('changes the password, expires both cookies and invalidates legacy and versioned sessions without changing the draft', async () => {
  const id = await candidate();
  const oldSession = cookies.get(authCookieName()) ?? '';
  expect((await verifySessionToken(oldSession))?.tv).toBe(0);
  const app = publicEnv.NEXT_PUBLIC_APP_NAME;
  const legacy = await new SignJWT({ email: 'candidate@example.invalid', role: 'user' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setSubject(id).setIssuer(app).setAudience(app)
    .setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(secret));
  cookies.set(authCookieName(), legacy);
  expect((await me(new Request(origin + '/api/auth/me'))).status).toBe(200);
  const [draft] = await db.insert(schema.applications).values({ userId: id, data: { saved: true } }).returning();

  await issue();
  const response = await redeem();
  expect(response.status).toBe(200);
  expect(response.headers.get('set-cookie')).toMatch(/Max-Age=0/i);
  expect(cookies.get(authCookieName())).toBe('');
  const [account] = await db.select().from(schema.users).where(eq(schema.users.id, id));
  expect(account.tokenVersion).toBe(1);
  expect(account.passwordChangedAt).toBeInstanceOf(Date);
  expect(await db.select().from(schema.applications)).toEqual([draft]);
  for (const revoked of [oldSession, legacy]) {
    cookies.set(authCookieName(), revoked);
    expect((await me(new Request(origin + '/api/auth/me'))).status).toBe(401);
    expect(cookies.get(authCookieName())).toBe('');
  }
  expect((await signIn(original)).status).toBe(401);
  expect((await signIn(replacement)).status).toBe(200);
  expect((await verifySessionToken(cookies.get(authCookieName()) ?? ''))?.tv).toBe(1);
});

it('rejects absent, expired, and reused tokens with the same response', async () => {
  await candidate();
  const absent = await redeem();
  expect(absent.status).toBe(400);
  expect(await absent.json()).toEqual(expired);
  await issue();
  await db.update(schema.passwordResetTokens).set({ expiresAt: new Date(0) });
  const timeout = await redeem();
  expect(timeout.status).toBe(400);
  expect(await timeout.json()).toEqual(expired);
  await issue();
  expect((await redeem()).status).toBe(200);
  const reused = await redeem();
  expect(reused.status).toBe(400);
  expect(await reused.json()).toEqual(expired);
});

it('allows exactly one concurrent reset and validates passwords before consuming the token', async () => {
  const id = await candidate();
  await issue();
  expect((await redeem('weak')).status).toBe(422);
  expect((await redeem(replacement, original)).status).toBe(422);
  const responses = await Promise.all([redeem(), redeem()]);
  expect(responses.map(({ status }) => status).sort()).toEqual([200, 400]);
  const [account] = await db.select().from(schema.users).where(eq(schema.users.id, id));
  expect(account.tokenVersion).toBe(1);
});

it('preserves staff login and the staff session during candidate recovery', async () => {
  const email = 'staff@example.invalid';
  await db.insert(schema.admins).values({ email, fullName: 'Staff Fixture', passwordHash: await hashPassword(original) });
  expect((await adminLogin(post('/api/admin/auth/login', { email, password: original }))).status).toBe(200);
  const staff = cookies.get(adminCookieName());
  expect(staff).toBeTruthy();
  await candidate();
  await issue();
  expect((await redeem()).status).toBe(200);
  expect(cookies.get(adminCookieName())).toBe(staff);
  expect((await adminMe(new Request(origin + '/api/admin/auth/me'))).status).toBe(200);
});
