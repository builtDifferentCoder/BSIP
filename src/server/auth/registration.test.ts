import { afterEach, expect, it, vi } from 'vitest';
import { POST as signup } from '@/app/api/auth/signup/route';
import { POST as login } from '@/app/api/auth/login/route';
import { publicEnv } from '@/lib/env';
import { registerUser } from './signup';
import { setSessionCookie } from './session';

vi.mock('server-only', () => ({}));
vi.mock('./signup', () => ({ registerUser: vi.fn() }));
vi.mock('./session', () => ({ setSessionCookie: vi.fn(), requireUser: vi.fn() }));
vi.mock('../admin-auth/session', () => ({ requireAdmin: vi.fn() }));
vi.mock('./throttle', () => ({
  verifyLogin: async () => ({ outcome: 'valid', user: { role: 'user' }, tokenVersion: 1 }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

function request(path: string, body: object) {
  const url = new URL(path, publicEnv.NEXT_PUBLIC_APP_URL);
  return new Request(url, { method: 'POST', headers: { origin: url.origin }, body: JSON.stringify(body) });
}

it.each([undefined, 'false', '1'])('blocks signup before validation or writes with flag %s', async value => {
  vi.stubEnv('CANDIDATE_REGISTRATION_OPEN', value);
  const response = await signup(request('/api/auth/signup', {}));
  expect(response.status).toBe(403);
  expect((await response.json()).error.code).toBe('REGISTRATION_CLOSED');
  expect(registerUser).not.toHaveBeenCalled();
  expect(setSessionCookie).not.toHaveBeenCalled();
});

it('keeps login available while registration is closed', async () => {
  vi.stubEnv('CANDIDATE_REGISTRATION_OPEN', 'false');
  vi.stubEnv('JWT_SECRET', 'x'.repeat(32));
  const response = await login(request('/api/auth/login', { cnic: '1'.repeat(13), password: 'fixture' }));
  expect(response.status).toBe(200);
  expect(setSessionCookie).toHaveBeenCalledOnce();
  expect(registerUser).not.toHaveBeenCalled();
});

it('only enables the signup validator when explicitly opened', async () => {
  vi.stubEnv('CANDIDATE_REGISTRATION_OPEN', 'true');
  expect((await signup(request('/api/auth/signup', {}))).status).toBe(422);
});
