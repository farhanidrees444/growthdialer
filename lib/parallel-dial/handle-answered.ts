import type { SupabaseClient } from '@supabase/supabase-js';
import { bridgeProspectToAgent } from './agent-bridge';
import { triggerParallelLegTrackingAsync } from './leg-tracking';
import { getTelephonyProvider } from '@/lib/telephony';
import { maybeAutoStartRecording } from '@/lib/recordings/auto-start';
import { closeLine, joinLine, joinsAtOnce, lineEnded, lineOf, tellLine } from './line';
import { savePickup } from './pickup-log';

async function hangupLeg(callControlId: string): Promise<void> {
  try {
    await getTelephonyProvider().hangupCall(callControlId);
  } catch (err) {
    console.error('[PARALLEL] hangup failed:', callControlId, err);
  }
}

async function cancelOtherLegs(
  supabase: SupabaseClient,
  sessionId: string,
  winnerLegId: string,
  userId: string,
  workspaceId: string | null,
  vmDrop: boolean,
): Promise<void> {
  const { data: otherLegs } = await supabase
    .from('parallel_dial_legs')
    .select('id, telnyx_call_id, call_id, status, phone, lead_id')
    .eq('session_id', sessionId)
    .neq('id', winnerLegId)
    .in('status', ['dialing', 'ringing', 'answered']);

  await Promise.all(
    (otherLegs ?? []).map(async (other) => {
      if (!other.telnyx_call_id) {
        await supabase
          .from('parallel_dial_legs')
          .update({ status: 'canceled', updated_at: new Date().toISOString() })
          .eq('id', other.id);
        triggerParallelLegTrackingAsync({
          event: 'leg_canceled',
          session_id: sessionId,
          leg_id: other.id,
          user_id: userId,
          workspace_id: workspaceId,
          telnyx_call_id: null,
          phone: other.phone,
          lead_id: other.lead_id,
          reason: 'no_call_control_id',
          at: new Date().toISOString(),
        });
        return;
      }
      {
        void vmDrop;
        await hangupLeg(other.telnyx_call_id);
        // A line we stopped before anyone picked up is not a try: the lead stays in the list and no call is logged.
        const unanswered = other.status !== 'answered';
        await supabase
          .from('parallel_dial_legs')
          .update({ status: 'canceled', ...(unanswered ? { call_id: null } : {}), updated_at: new Date().toISOString() })
          .eq('id', other.id);
        if (unanswered) {
          // The same line can be saved twice (once by the dial, once by the first event), so clear both.
          const byLine = await supabase.from('calls').delete().eq('telnyx_call_id', other.telnyx_call_id).is('answered_at', null).select('id');
          const byId = other.call_id
            ? await supabase.from('calls').delete().eq('id', other.call_id).is('answered_at', null).select('id')
            : { data: [], error: null };
          console.log('[PARALLEL] stopped line entries removed:', (byLine.data?.length ?? 0) + (byId.data?.length ?? 0),
            byLine.error?.message ?? byId.error?.message ?? '');
        }
        triggerParallelLegTrackingAsync({
          event: 'leg_canceled',
          session_id: sessionId,
          leg_id: other.id,
          user_id: userId,
          workspace_id: workspaceId,
          telnyx_call_id: other.telnyx_call_id,
          phone: other.phone,
          lead_id: other.lead_id,
          reason: 'winner_claimed',
          at: new Date().toISOString(),
        });
      }
    }),
  );
}

async function countPerson(supabase: SupabaseClient, sessionId: string): Promise<void> {
  const { data } = await supabase.from('parallel_dial_sessions').select('total_connects').eq('id', sessionId).maybeSingle();
  if (data) await supabase.from('parallel_dial_sessions').update({ total_connects: (data.total_connects ?? 0) + 1, updated_at: new Date().toISOString() }).eq('id', sessionId);
}

async function markSessionConnected(
  supabase: SupabaseClient,
  sessionId: string,
): Promise<void> {
  const { data: sess } = await supabase
    .from('parallel_dial_sessions')
    .select('total_connects')
    .eq('id', sessionId)
    .single();

  if (sess) {
    await supabase
      .from('parallel_dial_sessions')
      .update({
        status: 'connected',
        total_connects: (sess.total_connects ?? 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', sessionId);
  }
}

/**
 * Bridge a claimed winner leg to the agent (after AMD confirms human, or AMD off).
 */
export async function bridgeParallelWinner(
  supabase: SupabaseClient,
  legId: string,
  callControlId: string,
  fromNumber: string | null,
  userId: string,
): Promise<boolean> {
  const { data: leg } = await supabase
    .from('parallel_dial_legs')
    .select('id, session_id, is_winner, status, call_id')
    .eq('id', legId)
    .single();

  if (!leg?.is_winner || leg.status === 'connected') return false;

  const bridged = await bridgeProspectToAgent(
    supabase,
    userId,
    callControlId,
    fromNumber ?? process.env.TELNYX_FROM_NUMBER ?? '',
    leg.session_id,
    legId,
  );

  await supabase
    .from('parallel_dial_legs')
    .update({ status: 'connected', updated_at: new Date().toISOString() })
    .eq('id', legId);

  await markSessionConnected(supabase, leg.session_id);

  if (bridged && leg.call_id) {
    await startRecordingForParallelLeg(supabase, legId, callControlId);
  }

  return bridged;
}

async function startRecordingForParallelLeg(
  supabase: SupabaseClient,
  legId: string,
  callControlId: string,
): Promise<void> {
  const { data: leg } = await supabase
    .from('parallel_dial_legs')
    .select('call_id')
    .eq('id', legId)
    .maybeSingle();

  if (!leg?.call_id) return;

  const { data: callRow } = await supabase
    .from('calls')
    .select('id, user_id, telnyx_call_id, telnyx_webrtc_leg_id, recording_status')
    .eq('id', leg.call_id)
    .maybeSingle();

  if (!callRow) return;
  await maybeAutoStartRecording(supabase, callRow, callControlId);
}

/** A line on which a person was confirmed while someone else was still being heard. It is next. */
const PERSON_WAITS = 'person_waits';
interface RoundSession { id: string; user_id: string; workspace_id?: string | null; vm_drop_enabled?: boolean | null; amd_enabled?: boolean | null; status?: string; queue_config?: unknown }
const SESSION = 'id, user_id, workspace_id, vm_drop_enabled, amd_enabled, status, queue_config';

/**
 * Put a picked-up call on the user's open line. One at a time: false when somebody is already on it.
 * Whether it is a person is checked while they talk, so nobody says "hello" into silence.
 */
export async function putOnLine(supabase: SupabaseClient, sessionId: string, legId: string, callControlId: string, pickedUpAt: string | null = null): Promise<boolean> {
  const { data: session } = await supabase
    .from('parallel_dial_sessions')
    .update({ status: 'connected', updated_at: new Date().toISOString() })
    .eq('id', sessionId).eq('status', 'dialing').select(SESSION).maybeSingle();
  if (!session) return false;

  const [{ data: leg }, line] = await Promise.all([
    supabase.from('parallel_dial_legs')
      .update({ is_winner: true, status: 'answered', updated_at: new Date().toISOString() })
      .eq('id', legId).eq('is_winner', false).in('status', ['dialing', 'ringing', 'answered'])
      .select('id, call_id, phone, lead_name').maybeSingle(),
    joinLine(supabase, session as RoundSession, callControlId),
  ]);
  if (!leg || !line) {
    // They hung up in between, or the line could not take them. The round goes on.
    await hangupLeg(callControlId);
    if (leg) {
      await supabase.from('parallel_dial_legs').update({ is_winner: false, status: 'failed', updated_at: new Date().toISOString() }).eq('id', legId);
    }
    await nextOnLine(supabase, sessionId);
    return false;
  }
  const joinedAt = Date.now();
  await Promise.all([
    savePickup(supabase, { userId: session.user_id as string, callControlId, pickedUpAt, joinedAt }),
    tellLine(line.key, { type: 'on', leg: leg.id as string, call: (leg.call_id as string | null) ?? null, control: callControlId, phone: leg.phone as string, name: (leg.lead_name as string | null) ?? null }),
    supabase.from('calls').update({ telnyx_webrtc_leg_id: line.id }).eq('telnyx_call_id', callControlId),
  ]);
  await startRecordingForParallelLeg(supabase, legId, callControlId);
  return true;
}

/** The one on the line is a person: the other lines of the round are stopped. */
export async function confirmPerson(supabase: SupabaseClient, session: RoundSession, legId: string): Promise<void> {
  const { data: leg } = await supabase.from('parallel_dial_legs')
    .update({ status: 'connected', hangup_cause: null, updated_at: new Date().toISOString() })
    .eq('id', legId).eq('is_winner', true).eq('status', 'answered').select('id').maybeSingle();
  if (!leg) return;
  await Promise.all([
    cancelOtherLegs(supabase, session.id, legId, session.user_id, session.workspace_id ?? null, false),
    countPerson(supabase, session.id),
  ]);
}

/** The line is free again: the next one who picked up goes on it, a confirmed person first. Otherwise the round goes on. */
export async function nextOnLine(supabase: SupabaseClient, sessionId: string): Promise<void> {
  await supabase.from('parallel_dial_sessions').update({ status: 'dialing', updated_at: new Date().toISOString() }).eq('id', sessionId).eq('status', 'connected');
  const { data: waiting } = await supabase.from('parallel_dial_legs')
    .select('id, telnyx_call_id, hangup_cause, updated_at').eq('session_id', sessionId).eq('status', 'answered').eq('is_winner', false).order('updated_at', { ascending: true });
  const list = [...(waiting ?? [])].sort((a, b) => Number(b.hangup_cause === PERSON_WAITS) - Number(a.hangup_cause === PERSON_WAITS));
  for (const leg of list) {
    if (!leg.telnyx_call_id) continue;
    const { data: session } = await supabase.from('parallel_dial_sessions').select(SESSION).eq('id', sessionId).maybeSingle();
    // With a message to leave and no room for the line, only confirmed people are put through.
    if (!session || (session.vm_drop_enabled && !joinsAtOnce(session) && leg.hangup_cause !== PERSON_WAITS)) continue;
    if (await putOnLine(supabase, sessionId, leg.id as string, leg.telnyx_call_id as string, leg.updated_at as string | null)) {
      if (leg.hangup_cause === PERSON_WAITS) await confirmPerson(supabase, session as RoundSession, leg.id as string);
      return;
    }
    return; // that try already looked for the next one
  }
  await releaseSessionIfIdle(supabase, sessionId);
}

/** A person was confirmed on a line that is not on the open line yet. */
export async function personPickedUp(supabase: SupabaseClient, session: RoundSession, legId: string, callControlId: string, pickedUpAt: string | null = null): Promise<void> {
  if (await putOnLine(supabase, session.id, legId, callControlId, pickedUpAt)) { await confirmPerson(supabase, session, legId); return; }
  const { data: now } = await supabase.from('parallel_dial_legs').select('id, status, is_winner').eq('session_id', session.id).eq('is_winner', true).in('status', ['answered', 'connected']).is('hangup_cause', null).limit(1).maybeSingle();
  if (now?.status === 'answered') {
    // The one on the line may still turn out to be a voicemail. This person is next. The time they picked up at is kept.
    await supabase.from('parallel_dial_legs').update({ status: 'answered', hangup_cause: PERSON_WAITS }).eq('id', legId).in('status', ['dialing', 'ringing', 'answered']);
    return;
  }
  await hangupLeg(callControlId);
  await supabase.from('parallel_dial_legs').update({ status: 'canceled', updated_at: new Date().toISOString() }).eq('id', legId).in('status', ['dialing', 'ringing', 'answered']);
}

/** The user ended the call themselves, or passed over a voicemail before it was detected. */
export async function endOnLine(supabase: SupabaseClient, session: RoundSession, voicemail: boolean): Promise<boolean> {
  const { data: leg } = await supabase.from('parallel_dial_legs').select('id, telnyx_call_id, call_id, status')
    .eq('session_id', session.id).eq('is_winner', true).in('status', ['answered', 'connected']).is('hangup_cause', null).order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (!leg?.telnyx_call_id) return false;
  if (voicemail && leg.status === 'answered') {
    const { markVoicemail } = await import('./handle-amd');
    await markVoicemail(supabase, leg as { id: string; call_id: string | null }, leg.telnyx_call_id as string);
    await hangupLeg(leg.telnyx_call_id as string);
    await nextOnLine(supabase, session.id);
    return true;
  }
  // Ending the call says that it was one: the round is over and the result is asked.
  await confirmPerson(supabase, session, leg.id as string);
  await hangupLeg(leg.telnyx_call_id as string);
  return true;
}

/** The user's browser is gone: nobody may be called without them. */
export async function handleLineEnded(supabase: SupabaseClient, sessionId: string, lineId: string): Promise<void> {
  const { data: session } = await supabase.from('parallel_dial_sessions').select(SESSION).eq('id', sessionId).maybeSingle();
  const line = lineOf(session);
  if (!session || line?.id !== lineId) return;
  await lineEnded(supabase, sessionId, lineId);
  // In a room the other person would stay behind alone. A direct join ends by itself.
  if (line.room) {
    const { data: alone } = await supabase.from('parallel_dial_legs').select('telnyx_call_id').eq('session_id', sessionId).eq('is_winner', true).in('status', ['answered', 'connected']).is('hangup_cause', null);
    for (const leg of alone ?? []) if (leg.telnyx_call_id) await hangupLeg(leg.telnyx_call_id as string);
  }
  if (session.status === 'ended') return;
  const { cancelRingingLegs } = await import('./dial-batch');
  await cancelRingingLegs(supabase, sessionId);
  await supabase.from('parallel_dial_sessions').update({ status: 'active', updated_at: new Date().toISOString() }).eq('id', sessionId).in('status', ['dialing', 'connected']);
  console.log('[LINE] closed | session:', sessionId);
}

/**
 * Someone, or a machine, picked up. With an open line they are joined to it at once; without one
 * (or when a message is left on voicemails) the detection decides first.
 */
export async function handleParallelLegAnswered(
  supabase: SupabaseClient,
  callControlId: string,
  fromNumber: string | null,
  legId: string | null = null,
  pickedUpAt: string | null = null,
): Promise<{ bridged: boolean; sessionId?: string; legId?: string; pendingAmd?: boolean }> {
  const find = supabase.from('parallel_dial_legs').select('id, session_id, status, is_winner');
  const { data: leg } = await (legId ? find.eq('id', legId) : find.eq('telnyx_call_id', callControlId)).maybeSingle();
  if (!leg) return { bridged: false };
  // Already on the line: the quick path was faster.
  if (leg.is_winner) return { bridged: true, pendingAmd: true, sessionId: leg.session_id, legId: leg.id };

  const { data: session } = await supabase.from('parallel_dial_sessions').select(SESSION).eq('id', leg.session_id).maybeSingle();
  if (!session || !['dialing', 'active', 'connected'].includes(session.status)) {
    await hangupLeg(callControlId);
    await supabase.from('parallel_dial_legs').update({ status: 'canceled', updated_at: new Date().toISOString() }).eq('id', leg.id);
    return { bridged: false };
  }
  await supabase.from('parallel_dial_legs').update({ status: 'answered', updated_at: new Date().toISOString() }).eq('id', leg.id).in('status', ['dialing', 'ringing']);
  const waiting = { bridged: false, pendingAmd: true, sessionId: leg.session_id as string, legId: leg.id as string };

  if (joinsAtOnce(session)) {
    if (await putOnLine(supabase, session.id, leg.id, callControlId, pickedUpAt)) {
      if (!session.amd_enabled) await confirmPerson(supabase, session, leg.id);
      return { ...waiting, bridged: true };
    }
    if (session.status !== 'connected') return waiting;
    // Somebody is on the line. If that is a person for sure, this one cannot be taken; otherwise they wait for a moment.
    const { data: now } = await supabase.from('parallel_dial_legs').select('id').eq('session_id', session.id).eq('is_winner', true).eq('status', 'connected').is('hangup_cause', null).limit(1).maybeSingle();
    if (now) {
      await hangupLeg(callControlId);
      await supabase.from('parallel_dial_legs').update({ status: 'canceled', updated_at: new Date().toISOString() }).eq('id', leg.id);
    }
    return waiting;
  }
  if (session.status === 'connected' && !lineOf(session)) {
    await hangupLeg(callControlId);
    await supabase.from('parallel_dial_legs').update({ status: 'canceled', updated_at: new Date().toISOString() }).eq('id', leg.id);
    return { bridged: false };
  }
  // Voicemail also "answers". The other lines keep ringing until we know a person picked up.
  if (session.amd_enabled) return waiting;
  const bridged = await claimAndBridgeHuman(supabase, { id: leg.id, session_id: leg.session_id }, callControlId, fromNumber, session);
  return { bridged, sessionId: leg.session_id, legId: leg.id };
}

/**
 * The quick path, straight from the voice service's message and before anything is written down:
 * the call is on the user's line within a moment of being picked up.
 */
export async function answeredQuickly(supabase: SupabaseClient, state: Record<string, unknown> | null, callControlId: string, pickedUpAt: string | null = null): Promise<void> {
  const sessionId = state?.parallel_session_id, legId = state?.parallel_leg_id;
  if (typeof sessionId !== 'string' || typeof legId !== 'string' || state?.gd_agent_line) return;
  const { data: session } = await supabase.from('parallel_dial_sessions').select('queue_config, vm_drop_enabled, status').eq('id', sessionId).maybeSingle();
  if (session?.status !== 'dialing' || !joinsAtOnce(session)) return;
  await putOnLine(supabase, sessionId, legId, callControlId, pickedUpAt);
}

export async function handleParallelLegHangup(
  supabase: SupabaseClient,
  callControlId: string,
  hangupCause?: string | null,
  legId: string | null = null,
): Promise<void> {
  // A busy or wrong number can end before the call's own id is saved: the line of the round is then known by its own id.
  const find = supabase.from('parallel_dial_legs').select('id, session_id, status, is_winner, call_id');
  const { data: leg } = await (legId ? find.eq('id', legId) : find.eq('telnyx_call_id', callControlId)).maybeSingle();

  if (!leg) return;
  if (leg.is_winner && leg.status === 'connected') {
    const { data: session } = await supabase.from('parallel_dial_sessions').select('status, queue_config').eq('id', leg.session_id).maybeSingle();
    const line = lineOf(session);
    await supabase.from('parallel_dial_legs').update({ hangup_cause: hangupCause ?? 'ended' }).eq('id', leg.id);
    if (line) await tellLine(line.key, { type: 'off', leg: leg.id as string, why: 'ended' });
    // The person hung up: end the user's side too, or their screen stays on a dead call. The open line is kept for the next one.
    const { data: rows } = await supabase
      .from('calls').select('telnyx_webrtc_leg_id').eq('telnyx_call_id', callControlId).not('telnyx_webrtc_leg_id', 'is', null).limit(1);
    const userSide = rows?.[0]?.telnyx_webrtc_leg_id as string | undefined;
    if (userSide && userSide !== callControlId && userSide !== line?.id) await hangupLeg(userSide);
    if (session?.status === 'ended') await closeLine(line);
    // The conversation is over: the session can start its next round.
    await supabase
      .from('parallel_dial_sessions')
      .update({ status: 'active', updated_at: new Date().toISOString() })
      .eq('id', leg.session_id)
      .eq('status', 'connected');
    return;
  }

  const closeLegCallRow = async () => {
    if (!leg.call_id) return;
    const now = new Date().toISOString();
    await supabase
      .from('calls')
      .update({
        status: 'completed',
        ended_at: now,
        updated_at: now,
      })
      .eq('id', leg.call_id)
      .is('ended_at', null)
      .neq('status', 'answered');
  };

  if (leg.is_winner && leg.status === 'answered') {
    await supabase
      .from('parallel_dial_legs')
      .update({
        is_winner: false,
        status: 'no_answer',
        hangup_cause: hangupCause ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', leg.id);
    await closeLegCallRow();
    // Gone before it was clear who picked up: the screen goes on by itself.
    const { data: session } = await supabase.from('parallel_dial_sessions').select('queue_config').eq('id', leg.session_id).maybeSingle();
    const line = lineOf(session);
    if (line) {
      await tellLine(line.key, { type: 'off', leg: leg.id as string, why: 'gone' });
      await nextOnLine(supabase, leg.session_id as string);
      return;
    }
  } else if (!leg.is_winner) {
    const terminal = hangupCause === 'user_busy' ? 'busy' : 'no_answer';
    await supabase
      .from('parallel_dial_legs')
      .update({
        status: ['failed', 'canceled', 'voicemail'].includes(leg.status) ? leg.status : terminal,
        hangup_cause: hangupCause ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', leg.id);
    await closeLegCallRow();
  }

  await releaseSessionIfIdle(supabase, leg.session_id);
}

/** When no line of the round is still open and nobody was connected, the session is ready for the next round. */
export async function releaseSessionIfIdle(supabase: SupabaseClient, sessionId: string): Promise<void> {
  const { data: session } = await supabase
    .from('parallel_dial_sessions')
    .select('id, status')
    .eq('id', sessionId)
    .single();

  if (!session || session.status !== 'dialing') return;

  const { data: activeLegs } = await supabase
    .from('parallel_dial_legs')
    .select('id')
    .eq('session_id', sessionId)
    .in('status', ['dialing', 'ringing', 'answered']);

  if (!activeLegs?.length) {
    await supabase
      .from('parallel_dial_sessions')
      .update({ status: 'active', updated_at: new Date().toISOString() })
      .eq('id', sessionId);
  }
}

/**
 * A person was confirmed on this line. The first confirmed person of the round wins:
 * the other lines are stopped and this one is connected to the user.
 */
export async function claimAndBridgeHuman(
  supabase: SupabaseClient,
  leg: { id: string; session_id: string },
  callControlId: string,
  fromNumber: string | null,
  session: { user_id: string; workspace_id?: string | null },
): Promise<boolean> {
  const { data: sessionClaim } = await supabase
    .from('parallel_dial_sessions')
    .update({ status: 'connected', updated_at: new Date().toISOString() })
    .eq('id', leg.session_id)
    .eq('status', 'dialing')
    .select('id')
    .maybeSingle();

  const { data: claimed } = sessionClaim ? await supabase
    .from('parallel_dial_legs')
    .update({ is_winner: true, status: 'answered', updated_at: new Date().toISOString() })
    .eq('id', leg.id)
    .eq('is_winner', false)
    .in('status', ['dialing', 'ringing', 'answered'])
    .select('id')
    .maybeSingle() : { data: null };

  if (!claimed) {
    // Someone else was connected first, or the round is over.
    await hangupLeg(callControlId);
    await supabase
      .from('parallel_dial_legs')
      .update({ status: 'canceled', updated_at: new Date().toISOString() })
      .eq('id', leg.id)
      .in('status', ['dialing', 'ringing', 'answered']);
    return false;
  }

  await cancelOtherLegs(supabase, leg.session_id, leg.id, session.user_id, session.workspace_id ?? null, false);
  return bridgeParallelWinner(supabase, leg.id, callControlId, fromNumber, session.user_id);
}
