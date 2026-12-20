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

  const body = (await request.json().catch(() => ({}))) as { call_control_id?: unknown };
  const controlId = typeof body.call_control_id === 'string' ? body.call_control_id.trim() : '';
  if (!/^v3:[\w-]{10,}$/.test(controlId)) {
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
    .select('id')
    .eq('user_id', user.id)
    .or(`telnyx_call_id.eq.${controlId},telnyx_webrtc_leg_id.eq.${controlId}`)
    .limit(1)
    .maybeSingle();
  if (!call) return NextResponse.json({ started: false, reason: 'call_not_found' }, { status: 404 });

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
