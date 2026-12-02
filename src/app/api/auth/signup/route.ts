import { signupSchema } from '@/features/application/schema/auth';
import { loadAuthEnv } from '@/lib/env';
import { setSessionCookie } from '@/server/auth/session';
import { registerUser } from '@/server/auth/signup';
import { withRoute } from '@/server/auth/with-route';

export const POST = withRoute(async ({ input }) => {
  const settings = loadAuthEnv();
  const user = await registerUser(input, settings.BCRYPT_ROUNDS);
  await setSessionCookie(user, settings);
  return Response.json({ user }, { status: 201 });
}, { auth: 'public', mutating: true, schema: signupSchema });
