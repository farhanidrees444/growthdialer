import { NextRequest, NextResponse } from 'next/server';
import { GOOGLE_COOKIE, finishGoogle, googleClientId, googleUrl, startGoogle } from '@/lib/auth/google';
import { safeReturnPath } from '@/lib/auth/return-path';
import { createClient } from '@/lib/supabase/server';

const failed = (origin: string) => NextResponse.redirect(`${origin}/login?error=google`, 303);
// Google answers with a post from its own page, so the cookie has to travel with that.
const COOKIE = { httpOnly: true, secure: true, sameSite: 'none' as const, path: '/auth/google' };

/** "Continue with Google": sends the person to Google and remembers what we asked. */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const next = safeReturnPath(searchParams.get('next'));
  const clientId = googleClientId();
  if (!clientId) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`, skipBrowserRedirect: true } });
    return error || !data.url ? failed(origin) : NextResponse.redirect(data.url, 303);
  }
  const started = startGoogle(next);
  const response = NextResponse.redirect(googleUrl(clientId, origin, started), 303);
  response.cookies.set(GOOGLE_COOKIE, JSON.stringify(started), { ...COOKIE, maxAge: 600 });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

/** Google's answer. */
export async function POST(request: NextRequest) {
  const { origin } = request.nextUrl;
  const form = await request.formData().catch(() => null);
  const started = finishGoogle(request.cookies.get(GOOGLE_COOKIE)?.value, form?.get('state'));
  const token = form?.get('id_token');
  let response = failed(origin);
  if (started && typeof token === 'string') {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce: started.nonce });
    if (error) console.error('[google] sign-in refused:', error.code, error.message);
    else response = NextResponse.redirect(`${origin}${safeReturnPath(started.next)}`, 303);
  } else console.warn('[google] answer not accepted:', form?.get('error') ?? 'no match');
  response.cookies.set(GOOGLE_COOKIE, '', { ...COOKIE, maxAge: 0 });
  return response;
}
