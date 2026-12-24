import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { confirmLink, emailFrom, sameOrigin } from '@/lib/auth/account-link';
import { sendResetEmail } from '@/lib/email/account';
import { enforceRateLimit } from '@/lib/security/rate-limit';

/** Sends our own email to choose a new password. Never says whether the account exists. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Open the page and try again.' }, { status: 403 });
  const email = emailFrom(((await request.json().catch(() => ({}))) as { email?: unknown }).email);
  if (!email) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  const limited = (await enforceRateLimit(request, 'accountEmailIp')) ?? (await enforceRateLimit(request, 'accountEmail', email));
  if (limited) return limited;
  const service = createServiceClient();
  if (!service) return NextResponse.json({ error: 'Not available right now. Try again in a minute.' }, { status: 503 });
  const { data, error } = await service.auth.admin.generateLink({ type: 'recovery', email });
  if (error || !data?.properties?.hashed_token) {
    if (error && error.status !== 404 && error.code !== 'user_not_found') console.error('[reset] link not made:', error.code, error.message);
    return NextResponse.json({ sent: true });
  }
  const mail = await sendResetEmail(email, confirmLink(request.nextUrl.origin, data.properties.hashed_token, 'recovery', '/reset-password'));
  if (!mail.ok) console.error('[reset] email not sent:', mail.error);
  return NextResponse.json({ sent: true });
}
