import { withRoute } from '@/server/auth/with-route';

export const GET = withRoute(async ({ user }) => Response.json({ admin: user }), { auth: 'admin' });
