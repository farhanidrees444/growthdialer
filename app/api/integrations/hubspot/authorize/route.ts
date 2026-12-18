import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildHubspotAuthorizeUrl } from '@/lib/integrations/hubspot';
import { apiUnauthorized } from '@/lib/api/errors';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return apiUnauthorized();

  const workspaceId = request.nextUrl.searchParams.get('workspace_id');
  const body = workspaceId ? { workspace_id: workspaceId } : {};
  const access = await requireWorkspaceFromRequest(request, supabase, user.id, { body });
  if (isWorkspaceError(access)) return access;

  // CSRF protection: a random nonce is sent in the OAuth state and kept in an
  // httpOnly cookie; the callback accepts the code only when both match and
  // the signed-in user is the one who started the flow.
  const nonce = randomBytes(24).toString('base64url');
  const state = Buffer.from(JSON.stringify({
    userId: user.id,
    workspaceId: user.id,
    nonce,
  })).toString('base64url');

  const url = buildHubspotAuthorizeUrl(state);
  if (!url) {
    return NextResponse.json(
      { error: 'HubSpot is not configured. Add HUBSPOT_CLIENT_ID and HUBSPOT_CLIENT_SECRET.' },
      { status: 503 },
    );
  }

  const response = NextResponse.redirect(url);
  response.cookies.set('gd_hubspot_oauth', nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/integrations/hubspot',
    maxAge: 600,
  });
  return response;
}
