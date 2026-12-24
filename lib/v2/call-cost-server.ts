/** Saves what a call leg cost. Internal only: nothing is charged and nothing is shown to users. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { readLegCost } from '@/lib/v2/call-cost';

const missing = (code?: string) => code === '42P01' || code === 'PGRST205' || code === '42703' || code === 'PGRST204';

async function ownerOf(supabase: SupabaseClient, controlId: string | null, sessionId: string | null): Promise<{ userId: string | null; callId: string | null }> {
  const calls = () => supabase.from('calls').select('id, user_id');
  for (const [column, value] of [['telnyx_call_id', controlId], ['telnyx_webrtc_leg_id', controlId], ['telnyx_session_id', sessionId], ['telnyx_session_id', controlId]] as const) {
    if (!value) continue;
    const { data } = await calls().eq(column, value).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (data) return { userId: data.user_id as string, callId: data.id as string };
  }
  // One of several lines dialed at once: the leg knows its round, the round knows its user.
  if (controlId) {
    const { data: leg } = await supabase.from('parallel_dial_legs').select('call_id, session_id').eq('telnyx_call_id', controlId).maybeSingle();
    if (leg?.session_id) {
      const { data: round } = await supabase.from('parallel_dial_sessions').select('user_id').eq('id', leg.session_id).maybeSingle();
      return { userId: (round?.user_id as string | undefined) ?? null, callId: (leg.call_id as string | null) ?? null };
    }
  }
  return { userId: null, callId: null };
}

export async function saveLegCost(supabase: SupabaseClient, payload: unknown): Promise<void> {
  const leg = readLegCost(payload);
  if (!leg) return;
  const { userId, callId } = await ownerOf(supabase, leg.controlId, leg.sessionId);
  const { error } = await supabase.from('usage_costs').upsert({
    user_id: userId, kind: 'call', call_id: callId, provider_ref: leg.ref,
    provider_cost: leg.cost, currency: leg.currency, billed_seconds: leg.seconds, parts: leg.parts,
  }, { onConflict: 'provider_ref' });
  if (error) { if (!missing(error.code)) console.error('[call-cost] not saved:', error.message); return; }
  if (!callId) return;
  // A call can have more than one leg (browser side and phone side): the call shows their sum.
  const { data: rows } = await supabase.from('usage_costs').select('provider_cost').eq('call_id', callId);
  const sum = (rows ?? []).reduce((s, r) => s + Number(r.provider_cost), 0);
  const { error: failed } = await supabase.from('calls').update({ provider_cost: Math.round(sum * 1e6) / 1e6 }).eq('id', callId);
  if (failed && !missing(failed.code)) console.error('[call-cost] call not updated:', failed.message);
}
