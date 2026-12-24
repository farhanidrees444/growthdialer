import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { safeReturnPath } from '@/lib/auth/return-path';
import { confirmLink, emailFrom, sameOrigin } from '@/lib/auth/account-link';
import { sendAlreadyEmail, sendConfirmEmail } from '@/lib/email/account';
import { enforceRateLimit } from '@/lib/security/rate-limit';

const say = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Creates the account and sends our own email to confirm it. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return say('Open the sign-up page and try again.', 403);
  const body = (await request.json().catch(() => ({}))) as { email?: unknown; password?: unknown; name?: unknown; company?: unknown; next?: unknown };
  const email = emailFrom(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email) return say('Enter a valid email address.', 400);
  if (password.length < 8 || password.length > 72) return say('Use a password of 8 to 72 characters.', 400);
  const limited = (await enforceRateLimit(request, 'accountEmailIp')) ?? (await enforceRateLimit(request, 'accountEmail', email));
  if (limited) return limited;
  const service = createServiceClient();
  if (!service) return say('Sign-up is not available right now. Try again in a minute.', 503);

  const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 120) : '');
  const { data, error } = await service.auth.admin.generateLink({ type: 'signup', email, password, options: { data: { full_name: text(body.name), company: text(body.company) } } });
  if (error || !data?.properties?.hashed_token) {
    // The page says the same either way; the owner of the address learns what happened by email.
    if (error?.code === 'email_exists' || error?.code === 'user_already_exists' || /already (been )?registered/i.test(error?.message ?? '')) {
      await sendAlreadyEmail(email, `${request.nextUrl.origin}/login`);
      return NextResponse.json({ sent: true });
    }
    console.error('[signup] not created:', error?.code, error?.message);
    return error?.code === 'weak_password' ? say('Choose a stronger password.', 400) : say('We could not create your account. Try again in a minute.', 502);
  }
  const next = safeReturnPath(typeof body.next === 'string' ? body.next : null);
  const mail = await sendConfirmEmail(email, confirmLink(request.nextUrl.origin, data.properties.hashed_token, 'signup', next));
  if (!mail.ok) {
    console.error('[signup] confirm email not sent:', mail.error);
    return say('Your account is ready, but we could not send the email. Try again in a minute.', 502);
  }
  return NextResponse.json({ sent: true, id: data.user?.id ?? null });
}
