import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { exchangeHubspotCode } from '@/lib/integrations/hubspot';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const stateRaw = request.nextUrl.searchParams.get('state');
  const appBase = process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? '';

  if (!code || !stateRaw) {
    return NextResponse.redirect(`${appBase}/dashboard/integrations?error=hubspot_denied`);
  }

  let state: { userId: string; workspaceId: string; nonce?: string };
  try {
    state = JSON.parse(Buffer.from(stateRaw, 'base64url').toString()) as typeof state;
  } catch {
    return NextResponse.redirect(`${appBase}/dashboard/integrations?error=hubspot_state`);
  }

  // The OAuth state is not trusted on its own: it must carry the nonce set in
  // this browser's cookie by /authorize, and the signed-in user must be the
  // user named in it. This stops a forged state from attaching someone
  // else's CRM account to a victim's workspace.
  const cookieNonce = request.cookies.get('gd_hubspot_oauth')?.value;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (
    !user
    || !cookieNonce
    || !state.nonce
    || state.nonce !== cookieNonce
    || state.userId !== user.id
  ) {
    return NextResponse.redirect(`${appBase}/dashboard/integrations?error=hubspot_state`);
  }

  const tokens = await exchangeHubspotCode(code);
  if (!tokens) {
    return NextResponse.redirect(`${appBase}/dashboard/integrations?error=hubspot_token`);
  }

  const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

  await supabase.from('integration_credentials').upsert({
    user_id: user.id,
    workspace_id: user.id,
    provider: 'hubspot',
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: expiresAt,
    is_active: true,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id,provider' });

  const response = NextResponse.redirect(`${appBase}/dashboard/integrations?connected=hubspot`);
  response.cookies.delete({ name: 'gd_hubspot_oauth', path: '/api/integrations/hubspot' });
  return response;
}
