import { NextRequest, NextResponse } from 'next/server';
import { safeReturnPath } from '@/lib/auth/return-path';
import { createClient } from '@/lib/supabase/server';

/** Opens the link from our own emails: checks the one-time key and signs the person in. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const key = searchParams.get('key') ?? '', kind = searchParams.get('kind') === 'recovery' ? 'recovery' as const : 'signup' as const;
  const next = kind === 'recovery' ? '/reset-password' : safeReturnPath(searchParams.get('next'));
  if (/^[A-Za-z0-9_-]{16,200}$/.test(key)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: kind, token_hash: key });
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    console.warn('[confirm] link refused:', kind, error.code);
  }
  // Some mail programs open links first, which confirms the email. Then signing in simply works.
  return NextResponse.redirect(`${origin}/login?note=${kind === 'recovery' ? 'reset-link' : 'confirm-link'}`);
}
