/**
 * Closes lines the voice service went quiet about. The end of a call can get lost on the way to us;
 * without this one lost message would hold the whole round, and nobody else would be called.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { hangupCallControl } from './agent-bridge';
import { releaseSessionIfIdle } from './handle-answered';
import { silentLegs, type WatchedLeg } from '@/lib/v2/silent-legs';

/** Called each time the browser asks how the round is going. True when something was closed. */
export async function closeSilentLegs(supabase: SupabaseClient, session: { id: string; status: string }, legs: WatchedLeg[], now = Date.now()): Promise<boolean> {
  if (session.status !== 'dialing') return false;
  const silent = silentLegs(legs, now);
  if (silent.length === 0) return false;
  await Promise.all(silent.map(async (leg) => {
    // Only if nothing happened to it in the meantime.
    const { data } = await supabase.from('parallel_dial_legs')
      .update({ status: 'no_answer', hangup_cause: 'no_report', updated_at: new Date(now).toISOString() })
      .eq('id', leg.id).eq('status', leg.status).eq('is_winner', false).select('id').maybeSingle();
    if (!data) return;
    console.warn('[PARALLEL] no word about a line, closed:', leg.id, leg.status);
    const at = new Date(now).toISOString();
    if (leg.call_id) await supabase.from('calls').update({ status: 'completed', ended_at: at, updated_at: at }).eq('id', leg.call_id).is('ended_at', null);
    if (leg.telnyx_call_id) await hangupCallControl(leg.telnyx_call_id);
  }));
  await releaseSessionIfIdle(supabase, session.id);
  return true;
}
