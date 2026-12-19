import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, cookieOptions } from '@/lib/auth/cookies';

/**
 * Clears a session cookie that is signed but no longer valid (password or
 * authenticator changed, or the row is gone) and returns to sign-in.
 * Without this, the proxy (signature only) and the pages (full check)
 * would bounce between / and /overview.
 */
export function GET(req: NextRequest) {
  const url = req.nextUrl.clone();
  url.pathname = '/';
  url.search = '';
  const res = NextResponse.redirect(url);
  res.cookies.set(SESSION_COOKIE, '', cookieOptions(0));
  return res;
}
