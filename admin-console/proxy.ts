import { NextResponse, type NextRequest } from 'next/server';
import { isPublicPath, SESSION_COOKIE } from '@/lib/auth/cookies';
import { verifySession } from '@/lib/auth/tokens';
import { resolveSessionSecret } from '@/lib/auth/derive';

/**
 * Runs on every page, route handler and server action request:
 *  1. per-request nonce CSP (strict script-src, frame-ancestors none)
 *  2. session gate: anything but the sign-in / setup / recovery pages needs a
 *     valid signed session for the one allowed email. Pages, layouts, server
 *     actions and route handlers re-check the session (plus the session
 *     version in the database) on their own; this is the first fence.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // Inline style attributes (chart widths, bar heights) need 'unsafe-inline' for styles only.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');

  const secret = resolveSessionSecret() ?? '';
  const adminEmail = (process.env.ADMIN_EMAIL?.trim() || 'farhanidreesiub@gmail.com').toLowerCase();
  let signedIn = false;
  if (new TextEncoder().encode(secret).length >= 32) {
    const claims = await verifySession(request.cookies.get(SESSION_COOKIE)?.value, secret);
    signedIn = Boolean(claims && claims.email === adminEmail);
  }

  const withHeaders = (res: NextResponse) => {
    res.headers.set('Content-Security-Policy', csp);
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.headers.set('Cache-Control', 'no-store');
    return res;
  };

  // The daily cron calls the agents runner with CRON_SECRET instead of a
  // session. Let it through to the route handler, which checks the secret
  // in constant time (and the session for "Run now").
  const cronCall =
    pathname === '/api/agents/run' &&
    (process.env.CRON_SECRET?.trim().length ?? 0) >= 16 &&
    Boolean(request.headers.get('authorization') || request.headers.get('x-cron-secret'));

  if (!isPublicPath(pathname) && !signedIn && !cronCall) {
    if (pathname.startsWith('/api/')) {
      return withHeaders(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }));
    }
    const url = request.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    return withHeaders(NextResponse.redirect(url));
  }

  if (pathname === '/' && signedIn && request.method === 'GET') {
    const url = request.nextUrl.clone();
    url.pathname = '/overview';
    url.search = '';
    return withHeaders(NextResponse.redirect(url));
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  return withHeaders(NextResponse.next({ request: { headers: requestHeaders } }));
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|mark.svg|robots.txt).*)'],
};
