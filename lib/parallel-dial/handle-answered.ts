import type { SupabaseClient } from '@supabase/supabase-js';
import { bridgeProspectToAgent } from './agent-bridge';
import { dropVoicemailAndHangup } from '@/lib/voicemail/drop-on-call';
import { triggerParallelLegTrackingAsync } from './leg-tracking';
import { getTelephonyProvider } from '@/lib/telephony';
import { maybeAutoStartRecording } from '@/lib/recordings/auto-start';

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

/**
 * When a parallel-dial leg is answered, claim winner (first answer wins),
 * cancel other ringing legs, and bridge prospect to agent WebRTC.
 */
export async function handleParallelLegAnswered(
  supabase: SupabaseClient,
  callControlId: string,
  fromNumber: string | null,
): Promise<{ bridged: boolean; sessionId?: string; legId?: string; pendingAmd?: boolean }> {
  const { data: leg } = await supabase
    .from('parallel_dial_legs')
    .select('id, session_id, status, is_winner')
    .eq('telnyx_call_id', callControlId)
    .maybeSingle();

  if (!leg) return { bridged: false };

  const { data: sessionRow } = await supabase
    .from('parallel_dial_sessions')
    .select('user_id, workspace_id, vm_drop_enabled, amd_enabled, status')
    .eq('id', leg.session_id)
    .single();

  if (!sessionRow || !['dialing', 'active'].includes(sessionRow.status)) {
    await hangupLeg(callControlId);
    await supabase
      .from('parallel_dial_legs')
      .update({ status: 'canceled', updated_at: new Date().toISOString() })
      .eq('id', leg.id);
    return { bridged: false };
  }

  if (sessionRow.amd_enabled) {
    // Voicemail also "answers". The other lines keep ringing until we know a person picked up.
    await supabase
      .from('parallel_dial_legs')
      .update({ status: 'answered', updated_at: new Date().toISOString() })
      .eq('id', leg.id)
      .in('status', ['dialing', 'ringing']);
    return { bridged: false, pendingAmd: true, sessionId: leg.session_id, legId: leg.id };
  }

  const pendingStatus = 'connected';

  // Session-level lock: only the first answer while status=dialing wins the batch.
  const { data: sessionClaim } = await supabase
    .from('parallel_dial_sessions')
    .update({
      status: 'connected',
      updated_at: new Date().toISOString(),
    })
    .eq('id', leg.session_id)
    .eq('status', 'dialing')
    .select('id')
    .maybeSingle();

  if (!sessionClaim) {
    await hangupLeg(callControlId);
    await supabase
      .from('parallel_dial_legs')
      .update({ status: 'canceled', updated_at: new Date().toISOString() })
      .eq('id', leg.id);
    return { bridged: false };
  }

  const { data: claimed } = await supabase
    .from('parallel_dial_legs')
    .update({
      is_winner: true,
      status: pendingStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', leg.id)
    .eq('is_winner', false)
    .in('status', ['dialing', 'ringing', 'answered'])
    .select('id, session_id')
    .maybeSingle();

  if (!claimed) {
    await hangupLeg(callControlId);
    await supabase
      .from('parallel_dial_legs')
      .update({ status: 'canceled', updated_at: new Date().toISOString() })
      .eq('id', leg.id);
    return { bridged: false };
  }

  await cancelOtherLegs(
    supabase,
    claimed.session_id,
    claimed.id,
    sessionRow?.user_id ?? '',
    (sessionRow?.workspace_id as string | null) ?? null,
    sessionRow?.vm_drop_enabled ?? false,
  );

  if (sessionRow.amd_enabled) {
    triggerParallelLegTrackingAsync({
      event: 'leg_winner',
      session_id: claimed.session_id,
      leg_id: claimed.id,
      user_id: sessionRow.user_id,
      workspace_id: sessionRow.workspace_id,
      telnyx_call_id: callControlId,
      reason: 'pending_amd',
      at: new Date().toISOString(),
    });
    return {
      bridged: false,
      pendingAmd: true,
      sessionId: claimed.session_id,
      legId: claimed.id,
    };
  }

  const bridged = await bridgeProspectToAgent(
    supabase,
    sessionRow.user_id ?? '',
    callControlId,
    fromNumber ?? process.env.TELNYX_FROM_NUMBER ?? '',
    claimed.session_id,
    claimed.id,
  );

  if (bridged) {
    triggerParallelLegTrackingAsync({
      event: 'leg_winner',
      session_id: claimed.session_id,
      leg_id: claimed.id,
      user_id: sessionRow.user_id ?? '',
      workspace_id: sessionRow.workspace_id ?? null,
      telnyx_call_id: callControlId,
      at: new Date().toISOString(),
    });
  }

  await markSessionConnected(supabase, claimed.session_id);

  if (bridged) {
    await startRecordingForParallelLeg(supabase, claimed.id, callControlId);
  }

  return { bridged, sessionId: claimed.session_id, legId: claimed.id };
}

export async function handleParallelLegHangup(
  supabase: SupabaseClient,
  callControlId: string,
  hangupCause?: string | null,
): Promise<void> {
  const { data: leg } = await supabase
    .from('parallel_dial_legs')
    .select('id, session_id, status, is_winner, call_id')
    .eq('telnyx_call_id', callControlId)
    .maybeSingle();

  if (!leg) return;
  if (leg.is_winner && leg.status === 'connected') {
    // The person hung up: end the user's side too, or their screen stays on a dead call.
    const { data: rows } = await supabase
      .from('calls').select('telnyx_webrtc_leg_id').eq('telnyx_call_id', callControlId).not('telnyx_webrtc_leg_id', 'is', null).limit(1);
    const userSide = rows?.[0]?.telnyx_webrtc_leg_id as string | undefined;
    if (userSide && userSide !== callControlId) await hangupLeg(userSide);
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
