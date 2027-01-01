import { signupSchema } from '@/features/application/schema/auth';
import { registrationClosedMessage } from '@/features/auth/registration';
import { candidateRegistrationOpen, loadAuthEnv } from '@/lib/env';
import { RouteError } from '@/server/auth/errors';
import { setSessionCookie } from '@/server/auth/session';
import { registerUser } from '@/server/auth/signup';
import { withRoute } from '@/server/auth/with-route';

const closed = withRoute(async () => {
  throw new RouteError(403, 'REGISTRATION_CLOSED', registrationClosedMessage);
}, { auth: 'public', mutating: true });

const signup = withRoute(async ({ input }) => {
  const settings = loadAuthEnv();
  const user = await registerUser(input, settings.BCRYPT_ROUNDS);
  await setSessionCookie(user, settings);
  return Response.json({ user }, { status: 201 });
}, { auth: 'public', mutating: true, schema: signupSchema });

export function POST(request: Request) {
  return candidateRegistrationOpen() ? signup(request) : closed(request);
}
