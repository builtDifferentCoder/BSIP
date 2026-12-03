import { NextResponse, type NextRequest } from 'next/server';
import { loginPath } from '@/features/auth/redirect';
import { adminLoginPath } from '@/features/admin/auth';
import { verifyAdminToken } from '@/server/admin-auth/jwt';
import { adminCookieName, authCookieName } from '@/lib/env';
import { verifySessionToken } from '@/server/auth/jwt';

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const headers = new Headers(request.headers);
  headers.delete('x-basip-admin-page');
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    headers.set('x-basip-admin-page', pathname);
    const adminToken = request.cookies.get(adminCookieName())?.value;
    if (pathname !== '/admin/login' && (!adminToken || !await verifyAdminToken(adminToken))) {
      return NextResponse.redirect(new URL(adminLoginPath(pathname + search), request.url));
    }
    return NextResponse.next({ request: { headers } });
  }
  if (!/^\/(apply|dashboard|voucher|styleguide)(?:\/|$)/.test(pathname)) {
    return NextResponse.next({ request: { headers } });
  }
  const token = request.cookies.get(authCookieName())?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session) {
    if (pathname === '/apply/form-script') return new NextResponse(null, { status: 401 });
    return NextResponse.redirect(new URL(loginPath(pathname + search), request.url));
  }
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/((?!api/|_next/|favicon.ico).*)'],
};
