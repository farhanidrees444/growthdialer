import { NextResponse } from 'next/server';
import { setupAvailability } from '@/lib/auth/actions';
import { env } from '@/lib/env';

/**
 * Setup proof through the founder's Google sign-in on the product's auth
 * service: no email, so no sending limits. Google hands back to
 * /setup/verify, which checks the account is ADMIN_EMAIL.
 */
export async function GET() {
  const url = env.supabaseUrl()?.replace(/\/+$/, '');
  if (!url || (await setupAvailability()) !== 'open') {
    return NextResponse.redirect(new URL('/setup', env.consoleUrl()), 303);
  }
  const target = new URL(`${url}/auth/v1/authorize`);
  target.searchParams.set('provider', 'google');
  target.searchParams.set('redirect_to', `${env.consoleUrl()}/setup/verify`);
  target.searchParams.set('login_hint', env.adminEmail());
  return NextResponse.redirect(target.toString(), 303);
}
