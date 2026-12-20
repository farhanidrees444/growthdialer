import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { telephonyRequest } from '@/lib/telephony/telnyx/http';

/**
 * Start noise cancellation on the agent's side of a live call, when the user
 * has the switch on. Cleans the agent's voice before the other person hears it.
 * Outgoing calls only for now (the call must be registered to this user).
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // The browser sends whichever id it has for the call: the voice service's
  // own id, or its local id. The call row maps either one to the real id.
  const body = (await request.json().catch(() => ({}))) as { call_id?: unknown };
  const callId = typeof body.call_id === 'string' ? body.call_id.trim() : '';
  if (!/^[\w:-]{10,120}$/.test(callId)) {
    return NextResponse.json({ started: false, reason: 'no_call' });
  }

  const { data: settings } = await supabase
    .from('user_settings')
    .select('noise_cancellation')
    .eq('user_id', user.id)
    .maybeSingle();
  if (settings?.noise_cancellation !== true) {
    return NextResponse.json({ started: false, reason: 'off' });
  }

  // Only the user's own call. The row is written a moment after dialing, so the
  // browser retries this request while it is not there yet.
  const { data: call } = await supabase
    .from('calls')
    .select('id, telnyx_call_id')
    .eq('user_id', user.id)
    .eq('direction', 'outbound')
    .or(`telnyx_call_id.eq.${callId},telnyx_webrtc_leg_id.eq.${callId}`)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const controlId = (call?.telnyx_call_id as string | null | undefined) ?? '';
  // Not registered yet, or the voice service's id has not arrived: retry shortly.
  if (!call || !controlId.startsWith('v3:')) {
    return NextResponse.json({ started: false, reason: 'call_not_ready' }, { status: 404 });
  }

  try {
    await telephonyRequest(`/calls/${encodeURIComponent(controlId)}/actions/suppression_start`, {
      method: 'POST',
      body: JSON.stringify({ direction: 'inbound', noise_suppression_engine: 'Denoiser' }),
    });
    console.log('[v2/noise] started for call', call.id);
    return NextResponse.json({ started: true });
  } catch (err) {
    console.error('[v2/noise] start failed:', String(err).slice(0, 400));
    return NextResponse.json({ started: false, reason: 'service_error' }, { status: 502 });
  }
}
