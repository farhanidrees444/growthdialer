import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { hasCallTools } from '@/lib/v2/plan-server';
import { telephonyRequest } from '@/lib/telephony/telnyx/http';

/**
 * Start noise cancellation on the agent's side of a live call, when the user
 * has the switch on. Cleans the agent's voice before the other person hears it.
 * Works on outgoing and answered incoming calls that belong to this user.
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
  if (!(await hasCallTools(supabase, user.id))) return NextResponse.json({ started: false, reason: 'plan' });

  // Only the user's own call. The row is written a moment after dialing, so the
  // browser retries this request while it is not there yet.
  const { data: call } = await supabase
    .from('calls')
    .select('id, direction, telnyx_call_id, telnyx_webrtc_leg_id')
    .eq('user_id', user.id)
    .or(`telnyx_call_id.eq.${callId},telnyx_webrtc_leg_id.eq.${callId}`)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const mainId = (call?.telnyx_call_id as string | null | undefined) ?? '';
  const agentLegId = (call?.telnyx_webrtc_leg_id as string | null | undefined) ?? '';
  // Not registered yet, or the voice service's id has not arrived: retry shortly.
  if (!call || !mainId.startsWith('v3:')) {
    return NextResponse.json({ started: false, reason: 'call_not_ready' }, { status: 404 });
  }

  // Always the agent's voice. Outgoing: the call itself is the agent's side.
  // Incoming: the agent's own side of the call if we know it, otherwise the
  // audio sent out to the caller.
  const attempts: Array<{ id: string; direction: 'inbound' | 'outbound' }> = call.direction === 'inbound'
    ? [
        ...(agentLegId.startsWith('v3:') ? [{ id: agentLegId, direction: 'inbound' as const }] : []),
        { id: mainId, direction: 'outbound' as const },
      ]
    : [{ id: mainId, direction: 'inbound' as const }];

  let lastError = '';
  for (const [index, attempt] of attempts.entries()) {
    try {
      await telephonyRequest(`/calls/${encodeURIComponent(attempt.id)}/actions/suppression_start`, {
        method: 'POST',
        body: JSON.stringify({ direction: attempt.direction, noise_suppression_engine: 'Denoiser' }),
      });
      console.log('[v2/noise] started for call', call.id, call.direction, `route ${index + 1}`);
      return NextResponse.json({ started: true, route: index + 1 });
    } catch (err) {
      lastError = String(err).slice(0, 400);
    }
  }
  console.error('[v2/noise] start failed:', lastError);
  return NextResponse.json({ started: false, reason: 'service_error' }, { status: 502 });
}
