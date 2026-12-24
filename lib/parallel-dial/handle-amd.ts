import type { SupabaseClient } from '@supabase/supabase-js';
import { playMessageAndHangup, savedMessage } from '@/lib/voicemail/drop-on-call';
import { claimAndBridgeHuman, confirmPerson, nextOnLine, personPickedUp, releaseSessionIfIdle } from './handle-answered';
import { hangupCallControl } from './agent-bridge';
import { lineOf, tellLine, type OpenLine } from './line';
import { stepOut } from './room';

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
  legId: string | null = null,
): Promise<void> {
  const find = supabase.from('parallel_dial_legs').select('id, session_id, status, is_winner, call_id, updated_at');
  const { data: leg } = await (legId ? find.eq('id', legId) : find.eq('telnyx_call_id', callControlId)).maybeSingle();

  // Lines that were stopped, ended or already connected need nothing more.
  if (!leg || !['dialing', 'ringing', 'answered'].includes(leg.status)) return;

  const { data: session } = await supabase
    .from('parallel_dial_sessions')
    .select('id, user_id, workspace_id, vm_drop_enabled, amd_enabled, status, queue_config')
    .eq('id', leg.session_id)
    .single();

  if (!session?.amd_enabled) return;
  const line = lineOf(session);

  if (pickupKind(result) === 'machine') {
    if (leg.is_winner) {
      // The user heard the start of a greeting. The line is taken back, unless they are leaving their message.
      const { data: left } = await supabase.from('calls').select('id').eq('telnyx_call_id', callControlId).eq('disposition', 'voicemail').limit(1).maybeSingle();
      if (left) { await confirmPerson(supabase, session, leg.id); return; }
      const stays = await takeOffLine(supabase, leg, line, callControlId, !result.startsWith('fax'));
      if (stays) await waitForMessage(supabase, session, result, callControlId);
      return;
    }
    await markVoicemail(supabase, leg, callControlId);
    // The next people can be called while the message is left on this line.
    await releaseSessionIfIdle(supabase, leg.session_id);
    await waitForMessage(supabase, session, result, callControlId);
    return;
  }

  if (leg.is_winner) await confirmPerson(supabase, session, leg.id);
  else if (line) await personPickedUp(supabase, session, leg.id, callControlId, leg.status === 'answered' ? leg.updated_at as string | null : null);
  else await claimAndBridgeHuman(supabase, leg, callControlId, fromNumber, session);
}

/** Longest greeting we wait for before the line is ended without a message. */
const GREETING_MS = 36_000;

/** A voicemail leaves the user's line and the next person comes on it. True when it stays open for the message, null when it was taken off already: the end of the greeting and the detection can come together. */
async function takeOffLine(supabase: SupabaseClient, leg: OpenLeg & { session_id: string }, line: OpenLine | null, callControlId: string, forMessage: boolean): Promise<boolean | null> {
  const { data: mine } = await supabase.from('parallel_dial_legs').update({ is_winner: false, status: 'voicemail', updated_at: new Date().toISOString() })
    .eq('id', leg.id).eq('is_winner', true).in('status', ['dialing', 'ringing', 'answered']).select('id').maybeSingle();
  if (!mine) return null;
  await markVoicemail(supabase, leg, callControlId);
  const [, stays] = await Promise.all([
    line ? tellLine(line.key, { type: 'off', leg: leg.id, why: 'voicemail' }) : null,
    // Out of the user's ear, but still open.
    line?.room && forMessage ? stepOut(line.room, callControlId) : false,
  ]);
  if (!stays) await hangupCallControl(callControlId);
  await nextOnLine(supabase, leg.session_id);
  return stays;
}

/** The message starts when the greeting is over, which the voice service tells separately. If it never does, the line is not left open. */
async function waitForMessage(supabase: SupabaseClient, session: { user_id: string; vm_drop_enabled?: boolean | null }, result: string, callControlId: string): Promise<void> {
  if (session.vm_drop_enabled && !result.startsWith('fax') && await savedMessage(supabase, session.user_id)) {
    await new Promise((resolve) => setTimeout(resolve, GREETING_MS));
    const { data: row } = await supabase.from('calls').select('disposition').eq('telnyx_call_id', callControlId).eq('disposition', 'voicemail').limit(1).maybeSingle();
    if (row) return;
  }
  await hangupCallControl(callControlId);
}

type OpenLeg = { id: string; call_id: string | null };

/** Reached voicemail. It becomes "left voicemail" only if a message is really played. */
export async function markVoicemail(supabase: SupabaseClient, leg: OpenLeg, callControlId: string): Promise<void> {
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
  // Never on a line with a confirmed person, or that is already over.
  if (!leg || !['dialing', 'ringing', 'answered', 'voicemail'].includes(leg.status)) return;
  const { data: session } = await supabase.from('parallel_dial_sessions').select('user_id, vm_drop_enabled, amd_enabled, queue_config').eq('id', leg.session_id).single();
  if (!session?.amd_enabled) return;
  if (leg.is_winner) {
    // Heard by the user while it was unclear who it is. Only a machine has a greeting that ends, so the detection is not waited for.
    const line = lineOf(session);
    const { data: left } = await supabase.from('calls').select('id').eq('telnyx_call_id', callControlId).eq('disposition', 'voicemail').limit(1).maybeSingle();
    if (left) return;
    const stays = await takeOffLine(supabase, leg, line, callControlId, session.vm_drop_enabled === true);
    if (stays) await playMessageAndHangup(supabase, session.user_id, callControlId, leg.call_id);
    if (stays !== null) return;
    // Decided at the same moment. If it was a voicemail, it now waits for its message below.
    const { data: now } = await supabase.from('parallel_dial_legs').select('status').eq('id', leg.id).maybeSingle();
    if (now?.status !== 'voicemail') return;
    leg.status = 'voicemail';
  }
  // A beep can come before the detection result.
  if (leg.status !== 'voicemail') {
    await markVoicemail(supabase, leg, callControlId);
    await releaseSessionIfIdle(supabase, leg.session_id);
  }
  if (!session.vm_drop_enabled) { await hangupCallControl(callControlId); return; }
  await playMessageAndHangup(supabase, session.user_id, callControlId, leg.call_id);
}
