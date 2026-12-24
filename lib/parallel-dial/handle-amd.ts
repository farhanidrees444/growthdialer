import type { SupabaseClient } from '@supabase/supabase-js';
import { playMessageAndHangup, savedMessage } from '@/lib/voicemail/drop-on-call';
import { claimAndBridgeHuman, releaseSessionIfIdle } from './handle-answered';
import { hangupCallControl } from './agent-bridge';

export type PickupKind = 'machine' | 'person';

/**
 * What the detection result means. Results come as machine, human, not_sure, fax, silent,
 * or in the finer form human_residence, human_business, fax_detected, silence.
 * Unsure counts as a person: hanging up on a real person is worse than hearing a voicemail greeting.
 */
export function pickupKind(result: string): PickupKind {
  return result === 'machine' || result.startsWith('fax') ? 'machine' : 'person';
}

/** The detection result for one line of a round: voicemail is left behind, the first person is connected. */
export async function handleParallelLegAmd(
  supabase: SupabaseClient,
  callControlId: string,
  result: string,
  fromNumber: string | null,
): Promise<void> {
  const { data: leg } = await supabase
    .from('parallel_dial_legs')
    .select('id, session_id, status, is_winner, call_id')
    .eq('telnyx_call_id', callControlId)
    .maybeSingle();

  // Lines that were stopped, ended or already connected need nothing more.
  if (!leg || !['dialing', 'ringing', 'answered'].includes(leg.status)) return;

  const { data: session } = await supabase
    .from('parallel_dial_sessions')
    .select('user_id, workspace_id, vm_drop_enabled, amd_enabled')
    .eq('id', leg.session_id)
    .single();

  if (!session?.amd_enabled) return;

  if (pickupKind(result) === 'machine') {
    await markVoicemail(supabase, leg, callControlId);
    // The next people can be called while the message is left on this line.
    await releaseSessionIfIdle(supabase, leg.session_id);
    if (session.vm_drop_enabled && !result.startsWith('fax') && await savedMessage(supabase, session.user_id)) {
      // The message starts when the greeting is over, which the voice service tells separately.
      // If it never does, the line is not left open.
      await new Promise((resolve) => setTimeout(resolve, GREETING_MS));
      const { data: row } = await supabase.from('calls').select('disposition').eq('telnyx_call_id', callControlId).eq('disposition', 'voicemail').limit(1).maybeSingle();
      if (row) return;
    }
    await hangupCallControl(callControlId);
    return;
  }

  await claimAndBridgeHuman(supabase, leg, callControlId, fromNumber, session);
}

/** Longest greeting we wait for before the line is ended without a message. */
const GREETING_MS = 36_000;

type OpenLeg = { id: string; call_id: string | null };

/** Reached voicemail. It becomes "left voicemail" only if a message is really played. */
async function markVoicemail(supabase: SupabaseClient, leg: OpenLeg, callControlId: string): Promise<void> {
  const now = new Date().toISOString();
  await supabase.from('parallel_dial_legs').update({ is_winner: false, status: 'voicemail', updated_at: now }).eq('id', leg.id);
  // The same line can be saved twice, so mark it by its line id as well.
  await supabase.from('calls').update({ disposition: 'got_voicemail' }).eq('telnyx_call_id', callControlId).is('disposition', null);
  if (leg.call_id) {
    await supabase.from('calls').update({ disposition: 'got_voicemail' }).eq('id', leg.call_id).is('disposition', null);
    await supabase.from('calls').update({ status: 'completed', ended_at: now }).eq('id', leg.call_id).is('ended_at', null);
  }
}

/** The greeting is over, with a beep or without one: now the message can be heard. Then the line is ended. */
export async function handleParallelGreetingEnded(supabase: SupabaseClient, callControlId: string): Promise<void> {
  const { data: leg } = await supabase.from('parallel_dial_legs').select('id, session_id, status, is_winner, call_id').eq('telnyx_call_id', callControlId).maybeSingle();
  // Never on a line that was connected to a person, or that is already over.
  if (!leg || leg.is_winner || !['dialing', 'ringing', 'answered', 'voicemail'].includes(leg.status)) return;
  const { data: session } = await supabase.from('parallel_dial_sessions').select('user_id, vm_drop_enabled, amd_enabled').eq('id', leg.session_id).single();
  if (!session?.amd_enabled) return;
  // A beep can come before the detection result.
  if (leg.status !== 'voicemail') {
    await markVoicemail(supabase, leg, callControlId);
    await releaseSessionIfIdle(supabase, leg.session_id);
  }
  if (!session.vm_drop_enabled) { await hangupCallControl(callControlId); return; }
  await playMessageAndHangup(supabase, session.user_id, callControlId, leg.call_id);
}
