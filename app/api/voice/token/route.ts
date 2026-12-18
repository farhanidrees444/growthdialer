import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { getTelephonyProvider } from '@/lib/telephony';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const provider = getTelephonyProvider();
    if (!provider.isConfigured()) {
      return NextResponse.json({ error: 'Voice service is not configured' }, { status: 503 });
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const access = await requireWorkspaceFromRequest(request, supabase, user.id);
    if (isWorkspaceError(access)) return access;

    const token = await provider.getWebRTCToken(user.id, user.id);
    return NextResponse.json({
      token: token.loginToken,
      login_token: token.loginToken,
      credential_id: token.credentialId,
      sip_username: token.sipUsername,
      identity: user.id,
    });
  } catch (error) {
    console.error('[voice/token] error:', error);
    // Only pass through our own generic messages; never echo upstream error
    // text (it may name the voice vendor or leak configuration).
    const message = error instanceof Error ? error.message : '';
    const safe = /^(Voice service is not configured|Could not issue browser voice token)/.test(message);
    return NextResponse.json(
      { error: safe ? message : 'Could not issue voice credentials' },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
