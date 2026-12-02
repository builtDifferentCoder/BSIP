import { NextResponse, type NextRequest } from 'next/server';
import { loginPath } from '@/features/auth/redirect';
import { authCookieName } from '@/lib/env';
import { verifySessionToken } from '@/server/auth/jwt';

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(authCookieName())?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session) {
    if (pathname === '/apply/form-script') return new NextResponse(null, { status: 401 });
    return NextResponse.redirect(new URL(loginPath(pathname + search), request.url));
  }
  if ((pathname === '/admin' || pathname.startsWith('/admin/')) && session.role !== 'admin') {
    return new NextResponse('You do not have access to this page.', { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/apply/:path*', '/dashboard/:path*', '/voucher/:path*', '/styleguide/:path*', '/admin/:path*'],
};
