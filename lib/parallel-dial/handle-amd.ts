import type { SupabaseClient } from '@supabase/supabase-js';
import { dropVoicemailAndHangup } from '@/lib/voicemail/drop-on-call';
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
    const now = new Date().toISOString();
    await supabase
      .from('parallel_dial_legs')
      .update({ is_winner: false, status: 'voicemail', updated_at: now })
      .eq('id', leg.id);

    // Reached voicemail. It becomes "left voicemail" only if a message is really played.
    // The same line can be saved twice, so mark it by its line id as well.
    await supabase.from('calls').update({ disposition: 'got_voicemail' }).eq('telnyx_call_id', callControlId).is('disposition', null);
    if (leg.call_id) {
      await supabase.from('calls').update({ disposition: 'got_voicemail' }).eq('id', leg.call_id).is('disposition', null);
      await supabase.from('calls').update({ status: 'completed', ended_at: now }).eq('id', leg.call_id).is('ended_at', null);
    }

    if (session.vm_drop_enabled) {
      void dropVoicemailAndHangup(supabase, session.user_id, callControlId, leg.call_id, 15000);
    } else {
      await hangupCallControl(callControlId);
    }
    await releaseSessionIfIdle(supabase, leg.session_id);
    return;
  }

  await claimAndBridgeHuman(supabase, leg, callControlId, fromNumber, session);
}
