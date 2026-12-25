import { createServiceClient } from '@/lib/supabase/service';
import { claimWebhookEvent } from '@/lib/webhooks/dedup';
import { maybeAutoStartRecording } from '@/lib/recordings/auto-start';
import {
  handleCallRecordingSaved,
  resolveRecordingUrl,
} from '@/lib/recordings/handle-saved';
import { handleCoachLegAnswered } from '@/lib/coaching/telnyx-conference';
import { normalizeE164, normalizeInboundCallerId } from '@/lib/inbound/phone';
import { extractInboundCallerFromEventPayload } from '@/lib/telephony/telnyx/payload-utils';
import { findLeadByCallerPhone } from '@/lib/inbound/match-lead';
import { getCachedNumberOwner } from '@/lib/inbound/number-owner-cache';
import { completeInboundBridge } from '@/lib/inbound/bridge-to-browser';
import { decodeClientState } from '@/lib/inbound/telnyx-actions';
import { resolveUserWorkspaceId } from '@/lib/inbound/resolve-workspace';
import { shouldRecordInboundAnswer } from '@/lib/inbound/routing-matrix';
import {
  finalizeInboundMissed,
  findNativeAnsweredSibling,
  handleInboundCallInitiated,
} from '@/lib/telephony/telnyx/inbound-router';
import { sendMissedCallPush } from '@/lib/push/send';
import { voiceLog } from '@/lib/voice/structured-log';
import { voiceSessionLog } from '@/lib/voice/session-log';
import type { FastAnswerResult } from '@/lib/telnyx/fast-answer';
import { markWebhookProcessed } from '@/lib/telephony/telnyx/webhook-log';
import { placedByBrowser, readPermit } from '@/lib/v2/call-permit';
import { readCallControlAppId } from '@/lib/telephony/telnyx/env';
import { logCallEvent } from '@/lib/webhooks/log-call-event';
import { logInboundCallStep } from '@/lib/inbound/call-step-log';

function directionSaysInbound(direction: string | undefined): boolean | null {
  const d = (direction ?? '').toLowerCase();
  if (d === 'incoming' || d === 'inbound') return true;
  if (d === 'outgoing' || d === 'outbound') return false;
  return null;
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface TelnyxEventPayload {
  call_control_id?: string;
  call_leg_id?: string;
  call_session_id?: string;
  direction?: string;
  from?: string;
  caller_id_number?: string;
  from_number?: string;
  to?: string;
  state?: string;
  hangup_cause?: string;
  result?: string;
  start_time?: string;
  end_time?: string;
  // recording.saved: private Telnyx storage URL (requires auth header)
  recording_urls?: { mp3?: string; wav?: string };
  // recording.saved: public Telnyx S3 storage URL (no auth needed) — used when
  // storage is set to "Telnyx S3" in the portal; this is often the only URL populated
  public_recording_urls?: { mp3?: string; wav?: string };
  // recording.saved duration fields
  recording_duration_millis?: number;
  recording_started_at?: string;
  recording_ended_at?: string;
  duration_millis?: number;
  duration_seconds?: number;
  client_state?: string;
  connection_id?: string;
}

interface TelnyxEvent {
  event_type: string;
  id: string;
  occurred_at: string;
  payload: TelnyxEventPayload;
}

interface TelnyxWebhookBody {
  data: TelnyxEvent;
  meta?: Record<string, unknown>;
}

interface CallRow {
  id: string;
  user_id: string;
  lead_id: string | null;
  to_number: string | null;
  from_number: string | null;
  answered_at: string | null;
  direction: string | null;
  status: string | null;
  disposition: string | null;
  duration_seconds: number | null;
  was_recorded: boolean | null;
  ai_processing_status: string | null;
  ai_processed: boolean | null;
  ai_processed_at: string | null;
  recording_url: string | null;
  recording_supabase_path: string | null;
  recording_status: string | null;
  telnyx_call_id?: string | null;
  telnyx_webrtc_leg_id?: string | null;
  leg_b_status?: string | null;
  leg_b_call_control_id?: string | null;
  media_watchdog_deadline?: string | null;
  analytics_id: string | null;
  telnyx_session_id: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

type SupabaseClient = ReturnType<typeof createServiceClient>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Calls we place to a browser arrive at its own sign-in name, never at a phone number. */
const ringsBrowser = (to: string | undefined) => /^(sip:)?gencred/i.test(to ?? '');

/** The line of a several-lines round this event belongs to, known before the line's own id is saved. The user's own side carries that id too, but is not that call. */
const legIdOf = (state: Record<string, unknown> | null): string | null => (typeof state?.parallel_leg_id === 'string' && !state.gd_parallel_bridge ? state.parallel_leg_id : null);

/**
 * Missed inbound call → in-app notification + device push for the row's user
 * (the number owner for server-recorded inbound rows), honouring the
 * missed_call_notify setting. Best-effort; never throws.
 */
async function notifyMissedInbound(
  supabase: NonNullable<SupabaseClient>,
  row: { id: string; user_id: string; from_number: string | null; lead_id: string | null },
): Promise<void> {
  try {
    const { data: notifSettings } = await supabase
      .from('user_settings')
      .select('missed_call_notify')
      .eq('user_id', row.user_id)
      .maybeSingle();
    if ((notifSettings?.missed_call_notify as boolean | null) === false) return;

    await supabase.from('notifications').insert({
      user_id: row.user_id,
      type: 'call',
      title: 'Missed Call',
      body: `Missed inbound call from ${row.from_number ?? 'unknown number'}`,
      metadata: { call_id: row.id, from_number: row.from_number, lead_id: row.lead_id },
    }).maybeSingle();
    // Device push too, so the owner learns of the miss with the app closed.
    await sendMissedCallPush(supabase, row.user_id, row.from_number);
  } catch (err) {
    console.error('[INBOUND] missed-call notify failed:', err);
  }
}

/**
 * WebRTC outbound often sends call.answered before /api/calls/dial registers the row.
 */
async function findCallWithRetry(
  supabase: NonNullable<SupabaseClient>,
  sessionId: string | undefined,
  callControlId: string | undefined,
  select?: string,
): Promise<CallRow | null> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const row = await findCall(supabase, sessionId, callControlId, select);
    if (row) return row;
    if (attempt < 7) await sleep(250);
  }
  return null;
}

/**
 * Look up a call by telnyx_session_id first (preferred), fall back to
 * telnyx_call_id (call_control_id). Returns null if not found.
 */
async function findCall(
  supabase: NonNullable<SupabaseClient>,
  sessionId: string | undefined,
  callControlId: string | undefined,
  select = 'id, user_id, lead_id, to_number, from_number, answered_at, direction, duration_seconds, was_recorded, ai_processing_status, ai_processed, ai_processed_at, recording_url, recording_supabase_path, recording_status, analytics_id, telnyx_session_id, telnyx_call_id, telnyx_webrtc_leg_id, leg_b_status, leg_b_call_control_id, media_watchdog_deadline',
): Promise<CallRow | null> {
  // Try session ID first (more stable across call legs)
  if (sessionId) {
    const { data } = await supabase
      .from('calls')
      .select(select)
      .eq('telnyx_session_id', sessionId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) return data as unknown as CallRow;
  }
  // Fall back to call_control_id (PSTN leg)
  if (callControlId) {
    const { data } = await supabase
      .from('calls')
      .select(select)
      .eq('telnyx_call_id', callControlId)
      .maybeSingle();
    if (data) return data as unknown as CallRow;

    // WebRTC bridge leg (preferred column)
    const { data: webrtcPeer } = await supabase
      .from('calls')
      .select(select)
      .eq('telnyx_webrtc_leg_id', callControlId)
      .maybeSingle();
    if (webrtcPeer) return webrtcPeer as unknown as CallRow;

    // Legacy: WebRTC leg stored on telnyx_session_id before migration 051
    const { data: peer } = await supabase
      .from('calls')
      .select(select)
      .eq('telnyx_session_id', callControlId)
      .maybeSingle();
    if (peer) return peer as unknown as CallRow;
  }
  return null;
}

// ─── Background processor (invoked via waitUntil from route.ts) ───────────────

async function processTelnyxWebhookBackground(
  body: TelnyxWebhookBody,
  receivedAt: string,
  answerMeta: FastAnswerResult | null,
): Promise<void> {
  try {
    const event = body.data;
    const { event_type, payload } = event;
    const callControlId = payload.call_control_id;
    const callSessionId = payload.call_session_id;

    console.log(`[WEBHOOK] bg ${event_type} | session=${callSessionId} | control=${callControlId} | from=${payload.from} | to=${payload.to}`);
    // What the call cost us. Nothing else to do with this report.
    if ((event_type as string) === 'call.cost') {
      const { saveLegCost } = await import('@/lib/v2/call-cost-server');
      await saveLegCost(createServiceClient() as never, payload);
      return;
    }
    if (event_type === 'call.initiated') {
      console.log('[INBOUND-PAYLOAD]', JSON.stringify(payload, null, 2));
    }
    voiceLog.info(
      {
        service: 'telnyx-webhook',
        event: event_type,
        call_control_id: callControlId,
        session_id: callSessionId,
      },
      'Webhook received (background)',
    );

    const supabase = createServiceClient();
    if (!supabase) {
      console.warn('[WEBHOOK] Service client unavailable');
      return;
    }

    // Independent writes — run concurrently to cut hot-path latency.
    const [, claimed] = await Promise.all([
      logCallEvent(supabase, {
        call_control_id: callControlId ?? 'unknown',
        event_type,
        received_at: receivedAt,
        answer_sent_at: answerMeta?.answerSentAt ?? null,
        answer_response_time_ms: answerMeta?.responseTimeMs ?? null,
        telnyx_status: answerMeta?.telnyxStatus ?? null,
        error_message: answerMeta?.errorMessage ?? null,
      }),
      event.id
        ? claimWebhookEvent(supabase, event.id, 'telnyx', event_type)
        : Promise.resolve(true),
    ]);

    if (event.id && !claimed) {
      return;
    }

    // ── call.initiated ──────────────────────────────────────────────────────
    if (event_type === 'call.initiated') {
      if (!callControlId) {
        console.warn('[WEBHOOK] call.initiated missing call_control_id — skipping');
      } else {
        const bridgeState = decodeClientState(
          (payload as TelnyxEventPayload & { client_state?: string }).client_state,
        );
        if (bridgeState?.gd_inbound_leg_b || bridgeState?.gd_parallel_bridge || bridgeState?.gd_agent_line) {
          // Leg B of a SIP transfer (ring-group agent) or parallel-dial bridge leg —
          // internal signaling leg, never a customer-facing `calls` row.
          console.log('[WEBHOOK] Internal bridge/transfer leg initiated:', callControlId);
          return;
        }

        if (ringsBrowser(payload.to)) {
          // The browser's end of a call we placed to it. Not a caller: without this it was taken for
          // a call to an unknown number and hung up, and the browser saw its first ring withdrawn.
          console.log('[WEBHOOK] Browser end of an internal call:', callControlId);
          return;
        }

        const toNumber = normalizeE164(payload.to ?? '');
        const fromNumber = extractInboundCallerFromEventPayload(
          payload as unknown as Record<string, unknown>,
        );
        const ownedTo = await getCachedNumberOwner(supabase, toNumber);
        const dirInbound = directionSaysInbound(payload.direction);
        const treatAsInbound = dirInbound === true || (dirInbound === null && Boolean(ownedTo));

        if (treatAsInbound) {
        console.log('[INBOUND-RINGING]', { session: callSessionId, control: callControlId, from: fromNumber, to: toNumber });
        await handleInboundCallInitiated(supabase, {
          providerCallId: callControlId,
          callSessionId: callSessionId ?? undefined,
          fromNumber,
          toNumber,
        });
        } else {
        // A browser places its own calls: the server must have allowed this one, from this number.
        let allowedUser: string | null = null;
        if (placedByBrowser(payload, readCallControlAppId())) {
          const permit = await readPermit(supabase, normalizeE164(payload.from ?? ''), toNumber);
          allowedUser = permit.userId;
          if (!allowedUser && !permit.unknown) {
            console.warn('[WEBHOOK] browser call without a permit — ending it:', callControlId);
            const { hangupCallControl } = await import('@/lib/parallel-dial/agent-bridge');
            await hangupCallControl(callControlId);
            return;
          }
        }
        // ── OUTBOUND CALL — update existing row only (WebRTC dial route owns insert) ──
        const { data: existingOutbound } = await supabase
          .from('calls')
          .select('id')
          .eq('telnyx_call_id', callControlId)
          .maybeSingle();

        if (existingOutbound) {
          const { error } = await supabase
            .from('calls')
            .update({
              telnyx_session_id: callSessionId ?? null,
              status: 'ringing',
              from_number: payload.from ?? null,
              to_number: payload.to ?? null,
            })
            .eq('id', existingOutbound.id);
          if (error) console.error('[WEBHOOK] call.initiated outbound update error:', error);
          else console.log('[WEBHOOK] call.initiated — updated outbound row:', existingOutbound.id);
        } else {
          const fromNumber = normalizeE164(payload.from ?? '');
          const toNumber = normalizeE164(payload.to ?? '');
          const ownedFrom = fromNumber && !allowedUser
            ? await getCachedNumberOwner(supabase, fromNumber)
            : null;

          // The permit names the caller, also when they call from their own phone number.
          if (allowedUser || ownedFrom?.user_id) {
            const userId = allowedUser ?? (ownedFrom!.user_id as string);
            const workspaceId =
              (ownedFrom?.workspace_id as string | null | undefined)
              ?? await resolveUserWorkspaceId(supabase, userId);
            // The browser may have registered this call first under its own
            // id. Adopt that row (keep its lead) instead of adding a second one.
            const { data: browserRow } = toNumber
              ? await supabase
                  .from('calls')
                  .select('id, telnyx_call_id')
                  .eq('user_id', userId)
                  .eq('direction', 'outbound')
                  .eq('to_number', toNumber)
                  .is('telnyx_session_id', null)
                  .is('telnyx_webrtc_leg_id', null)
                  .gte('started_at', new Date(Date.now() - 60_000).toISOString())
                  .order('started_at', { ascending: false })
                  .limit(1)
                  .maybeSingle()
              : { data: null };
            if (browserRow?.id) {
              const { error: adoptErr } = await supabase
                .from('calls')
                .update({
                  telnyx_call_id: callControlId,
                  telnyx_webrtc_leg_id: browserRow.telnyx_call_id,
                  telnyx_session_id: callSessionId ?? null,
                  workspace_id: workspaceId,
                  status: 'ringing',
                })
                .eq('id', browserRow.id);
              if (!adoptErr) {
                console.log('[WEBHOOK] call.initiated — adopted browser row:', browserRow.id);
                return;
              }
              console.warn('[WEBHOOK] call.initiated — adopt failed, bootstrapping:', adoptErr.message);
            }

            const { data: bootstrapped, error: bootstrapErr } = await supabase
              .from('calls')
              .insert({
                user_id: userId,
                workspace_id: workspaceId,
                direction: 'outbound',
                telnyx_call_id: callControlId,
                telnyx_session_id: callSessionId ?? null,
                from_number: fromNumber,
                to_number: toNumber,
                status: 'ringing',
                started_at: new Date().toISOString(),
              })
              .select('id')
              .single();

            if (bootstrapErr) {
              console.log(
                '[WEBHOOK] call.initiated — outbound bootstrap race (dial may own insert):',
                bootstrapErr.message,
              );
            } else {
              console.log('[WEBHOOK] call.initiated — outbound row bootstrapped:', bootstrapped?.id);
            }
          } else {
            console.log(
              '[WEBHOOK] call.initiated — outbound row pending (unknown caller ID):',
              callControlId,
            );
          }
        }
        }
      }
    }

    // ── call.ringing ────────────────────────────────────────────────────────
    else if (event_type === 'call.ringing') {
      // Leg B (agent's SIP transfer target) started ringing — track it so the
      // accept flow can see the transfer is live before answering the PSTN leg.
      const ringingBridgeState = decodeClientState(payload.client_state);
      const ringingSessionId = ringingBridgeState?.telnyx_session_id
        ?? ringingBridgeState?.inbound_call_id;
      if (ringingBridgeState?.gd_inbound_leg_b && ringingSessionId && callControlId) {
        const { findInboundCallBySession } = await import('@/lib/telephony/telnyx/inbound-router');
        const inboundRingRow = await findInboundCallBySession(supabase, String(ringingSessionId));
        if (inboundRingRow?.id) {
          await supabase
            .from('calls')
            .update({
              leg_b_status: 'ringing',
              leg_b_call_control_id: callControlId,
            })
            .eq('id', inboundRingRow.id);
          console.log('[INBOUND] Leg B ringing:', String(ringingSessionId));
        }
        return;
      }

      console.log('[WEBHOOK] call.ringing — receiver phone is ringing:', {
        callControlId,
        from: payload.from,
        to: payload.to,
      });
      if (callControlId) {
        const { data: ringRow } = await supabase
          .from('calls')
          .select('id, direction')
          .eq('telnyx_call_id', callControlId)
          .maybeSingle();

        if (ringRow?.direction === 'inbound') {
          // Inbound PSTN ring — never overwrite telnyx_webrtc_leg_id / session used for bridge.
          await supabase
            .from('calls')
            .update({ status: 'ringing' })
            .eq('id', ringRow.id);
        } else {
          await supabase
            .from('calls')
            .update({
              status: 'ringing',
              ...(callSessionId ? { telnyx_session_id: callSessionId } : {}),
            })
            .eq('telnyx_call_id', callControlId);
        }

        await supabase
          .from('parallel_dial_legs')
          .update({ status: 'ringing', updated_at: new Date().toISOString() })
          .eq('telnyx_call_id', callControlId)
          .in('status', ['dialing']);
      }
    }

    // ── AMD (parallel dial machine/human detection) ─────────────────────────
    else if (
      event_type === 'call.machine.detection.ended'
      || event_type === 'call.machine.premium.detection.ended'
    ) {
      if (callControlId) {
        const amdResult = payload.result ?? 'not_sure';
        const { handleParallelLegAmd } = await import('@/lib/parallel-dial/handle-amd');
        await handleParallelLegAmd(
          supabase,
          callControlId,
          amdResult,
          payload.from ?? null,
          legIdOf(decodeClientState(payload.client_state)),
        );
        console.log('[WEBHOOK] AMD result:', amdResult, 'for', callControlId);
      }
    }

    // ── The greeting of an answering machine is over: leave the message ─────
    else if (
      event_type === 'call.machine.premium.greeting.ended'
      || event_type === 'call.machine.greeting.ended'
    ) {
      if (callControlId) {
        const { handleParallelGreetingEnded } = await import('@/lib/parallel-dial/handle-amd');
        console.log('[WEBHOOK] greeting over:', payload.result ?? '', 'for', callControlId);
        await handleParallelGreetingEnded(supabase, callControlId);
      }
    }

    // ── call.answered ───────────────────────────────────────────────────────
    else if (event_type === 'call.answered') {
      const answeredBridgeState = decodeClientState(
        (payload as TelnyxEventPayload & { client_state?: string }).client_state,
      );

      if (answeredBridgeState?.gd_agent_line && callControlId) {
        const { lineAnswered } = await import('@/lib/parallel-dial/line');
        await lineAnswered(supabase, String(answeredBridgeState.parallel_session_id), String(answeredBridgeState.line_key), callControlId);
        console.log('[LINE] open | session:', String(answeredBridgeState.parallel_session_id));
        return;
      }

      if (answeredBridgeState?.gd_coaching_join && callControlId) {
        await handleCoachLegAnswered(supabase, callControlId, answeredBridgeState);
        console.log('[COACHING] Coach leg joined conference:', callControlId);
        return;
      }

      if (
        answeredBridgeState?.gd_parallel_bridge
        && answeredBridgeState.prospect_call_control_id
        && callControlId
      ) {
        // This leg was dialed linked to the picked-up line, so the voice service joins the two
        // by itself when the browser answers. Nothing more to do here.
        console.log('[PARALLEL] WebRTC leg answered | prospect:', String(answeredBridgeState.prospect_call_control_id));
        return;
      }

      const legBSessionId = answeredBridgeState?.telnyx_session_id
        ?? answeredBridgeState?.inbound_call_id;
      if (
        answeredBridgeState?.gd_inbound_leg_b
        && legBSessionId
        && callControlId
      ) {
        const telnyxSessionId = String(legBSessionId);
        const agentId = String(answeredBridgeState.agent_id ?? '');

        await logInboundCallStep(supabase, callControlId, 'leg_b_answered');

        const { findInboundCallBySession } = await import('@/lib/telephony/telnyx/inbound-router');
        const inboundRow = await findInboundCallBySession(supabase, telnyxSessionId);

        // Media-plane state: Leg B is the browser leg — record it so the accept
        // flow only answers the PSTN leg once a live peer exists.
        if (inboundRow?.id && callControlId) {
          await supabase
            .from('calls')
            .update({
              leg_b_status: 'answered',
              leg_b_call_control_id: callControlId,
              telnyx_webrtc_leg_id: callControlId,
            })
            .eq('id', inboundRow.id);
        }

        // Cloud-first hunt: the agent leg answered — bridge it to the anchored
        // caller leg. Compare-and-set inside onHuntLegAnswered guarantees only
        // the first answered leg wins.
        const huntAnchored = !!(inboundRow as { cloud_anchored_at?: string | null } | null)
          ?.cloud_anchored_at;
        if (huntAnchored && inboundRow?.id && callControlId) {
          const { onHuntLegAnswered } = await import('@/lib/telephony/telnyx/cloud-hunt');
          const consumed = await onHuntLegAnswered(supabase, telnyxSessionId, callControlId);
          if (consumed) return;
        }

        if (
          inboundRow
          && (inboundRow.status === 'answered' || inboundRow.status === 'active')
          && agentId
        ) {
          const pstnId = inboundRow.telnyx_call_id as string;
          const { data: callRow } = await supabase
            .from('calls')
            .select('id, to_number, from_number, user_id, telnyx_call_id, recording_status')
            .eq('telnyx_call_id', pstnId)
            .maybeSingle();

          if (callRow?.id) {
            await logInboundCallStep(supabase, pstnId, 'active');
            const recordEnabled = await shouldRecordInboundAnswer(
              supabase,
              agentId,
              undefined,
              callRow.to_number as string | undefined,
            );
            if (recordEnabled && callRow?.id) {
              await maybeAutoStartRecording(supabase, callRow, pstnId);
            }
          }
        } else if (inboundRow?.status === 'ringing') {
          console.log('[INBOUND] Leg B answered before agent accept — not marking connected:', telnyxSessionId);
        }

        console.log('[INBOUND] Leg B (agent) answered — inbound status:', inboundRow?.status ?? 'unknown');
        return;
      }

      // A line of a several-lines round is recorded once a person is confirmed and connected, not at pickup.
      let waitingForPerson = false;
      if (callControlId) {
        const { handleParallelLegAnswered } = await import('@/lib/parallel-dial/handle-answered');
        const parallel = await handleParallelLegAnswered(
          supabase,
          callControlId,
          payload.from ?? null,
          legIdOf(answeredBridgeState),
          event.occurred_at ?? null,
        );
        waitingForPerson = Boolean(parallel.pendingAmd);
        if (parallel.sessionId) {
          console.log('[WEBHOOK] parallel leg answered — session:', parallel.sessionId, 'bridged:', parallel.bridged);
        }
      }

      const callRow = await findCallWithRetry(supabase, callSessionId, callControlId);
      if (!callRow) {
        console.warn(
          '[WEBHOOK] call.answered — call not found after retry. session:',
          callSessionId,
          '| control:',
          callControlId,
        );
        return;
      }

      console.log('[WEBHOOK] call.answered — call id:', callRow.id);

      // Inbound PSTN leg answered before agent accept — keep ringing until Accept API.
      if (
        callRow.direction === 'inbound'
        && (callRow.status === 'ringing' || callRow.status === null)
        && !callRow.answered_at
        && callControlId
        && callRow.telnyx_call_id === callControlId
      ) {
        console.log('[INBOUND-AUTO-ANSWER-BLOCKED] call.answered ignored while status=ringing', callControlId);
        await logInboundCallStep(supabase, callControlId, 'leg_a_answered');
        return;
      }

      // Outbound (and inbound already accepted): mark answered when media is up.
      const nextStatus = callRow.direction === 'inbound' ? 'active' : 'answered';
      const shouldSetAnswered =
        callRow.direction !== 'inbound' || callRow.status === 'active' || !!callRow.answered_at;

      await supabase
        .from('calls')
        .update({
          status: nextStatus,
          ...(shouldSetAnswered ? { answered_at: callRow.answered_at ?? new Date().toISOString() } : {}),
          ...(callSessionId && !callRow.telnyx_session_id ? { telnyx_session_id: callSessionId } : {}),
        })
        .eq('id', callRow.id);

      if (callRow.direction === 'inbound' && callControlId && shouldSetAnswered) {
        await logInboundCallStep(supabase, callControlId, 'active');
      }

      if (callControlId && !waitingForPerson) {
        await maybeAutoStartRecording(supabase, callRow, callControlId);
      }

      // Activity log
      await supabase.from('activities').insert({
        user_id: callRow.user_id,
        type: 'call',
        lead_id: callRow.lead_id ?? null,
        description: `Call answered${callRow.lead_id ? '' : ` — ${callRow.to_number ?? 'unknown'}`}`,
        metadata: { event: 'call.answered', call_id: callRow.id },
      }).maybeSingle();
    }

    // ── call.hangup ─────────────────────────────────────────────────────────
    else if (event_type === 'call.hangup') {
      if (callControlId) {
        const { handleParallelLegHangup } = await import('@/lib/parallel-dial/handle-answered');
        await handleParallelLegHangup(supabase, callControlId, payload.hangup_cause ?? null, legIdOf(decodeClientState(payload.client_state)));
      }

      const hangupBridgeState = decodeClientState(payload.client_state);
      if (hangupBridgeState?.gd_agent_line && callControlId) {
        const { handleLineEnded } = await import('@/lib/parallel-dial/handle-answered');
        await handleLineEnded(supabase, String(hangupBridgeState.parallel_session_id), callControlId);
        return;
      }

      // The user's side of a several-lines call ended: end the other person's side too,
      // so nobody is left on a silent line.
      if (hangupBridgeState?.gd_parallel_bridge && hangupBridgeState.prospect_call_control_id) {
        const { hangupCallControl } = await import('@/lib/parallel-dial/agent-bridge');
        await hangupCallControl(String(hangupBridgeState.prospect_call_control_id));
      }

      // Leg B (agent's SIP transfer target) hung up/rejected/unreachable — the
      // original PSTN leg is untouched by this (Telnyx keeps it live per the
      // transfer contract), so advance the ring group to the next agent instead
      // of treating this as the call ending. Checked by tagged client_state,
      // not the shared call_session_id, since Leg B shares that session with
      // the original leg and a heuristic match would wrongly mark it missed.
      const hangupSessionId = hangupBridgeState?.telnyx_session_id
        ?? hangupBridgeState?.inbound_call_id;
      if (hangupBridgeState?.gd_inbound_leg_b && hangupSessionId) {
        const telnyxSessionId = String(hangupSessionId);
        const { findInboundCallBySession, advanceInboundRingGroup } = await import('@/lib/telephony/telnyx/inbound-router');
        const inboundRow = await findInboundCallBySession(supabase, telnyxSessionId);
        const huntRow = inboundRow as unknown as {
          id: string;
          status: string | null;
          telnyx_call_id: string | null;
          leg_b_call_control_id: string | null;
          cloud_anchored_at: string | null;
          hunt_step: string | null;
        } | null;
        const huntStep = huntRow?.hunt_step ?? null;

        // ── Cloud-first hunt leg hangup ──────────────────────────────────
        if (huntRow?.cloud_anchored_at) {
          const hungPhase = hangupBridgeState.gd_hunt_phase as string | undefined;

          // Agent hung up after a successful bridge — end the caller leg too
          // so the caller isn't parked in dead air. Only the actually-bridged
          // leg triggers this; hangups from superseded legs are stale.
          if (
            huntStep === 'done'
            && (huntRow.status === 'answered' || huntRow.status === 'active')
            && callControlId
            && huntRow.leg_b_call_control_id
            && callControlId === huntRow.leg_b_call_control_id
          ) {
            console.log('[CLOUD-HUNT] agent hung up after bridge — ending caller leg:', telnyxSessionId);
            await supabase
              .from('calls')
              .update({ leg_b_status: 'hungup' })
              .eq('id', huntRow.id);
            if (huntRow.telnyx_call_id) {
              const { hangupProviderCall } = await import('@/lib/telephony/telnyx/outbound');
              await hangupProviderCall(huntRow.telnyx_call_id).catch(() => undefined);
            }
            await supabase
              .from('calls')
              .update({ status: 'completed', ended_at: new Date().toISOString() })
              .eq('id', huntRow.id);
            return;
          }

          // Active hunt phase — only the current phase's leg may advance the
          // hunt; hangups from superseded legs are stale and ignored.
          const phaseActive = huntStep === 'browser_active' || huntStep === 'mobile_active';
          const currentPhase = typeof huntStep === 'string'
            ? huntStep.replace(/_active$/, '')
            : null;
          if (
            huntRow.status === 'ringing'
            && phaseActive
            && hungPhase
            && hungPhase === currentPhase
          ) {
            await supabase
              .from('calls')
              .update({ leg_b_status: 'hungup' })
              .eq('id', huntRow.id);
            console.log('[CLOUD-HUNT] hunt leg hangup — advancing:', telnyxSessionId);
            await advanceInboundRingGroup(supabase, telnyxSessionId, 'agent_unreachable');
          } else {
            console.log('[CLOUD-HUNT] stale leg-B hangup ignored:', {
              session: telnyxSessionId,
              hungPhase,
              huntStep,
            });
          }
          return;
        }

        if (inboundRow?.id) {
          await supabase
            .from('calls')
            .update({ leg_b_status: 'hungup' })
            .eq('id', inboundRow.id);
        }

        if (inboundRow?.status === 'ringing') {
          console.log('[INBOUND] Leg B hangup while ringing — advancing ring group:', telnyxSessionId);
          await advanceInboundRingGroup(supabase, telnyxSessionId, 'agent_unreachable');
        } else {
          console.log('[INBOUND] Leg B hangup — inbound call already', inboundRow?.status ?? 'resolved');
        }
        return;
      }

      const callRow = await findCall(
        supabase, callSessionId, callControlId,
        'id, user_id, lead_id, answered_at, to_number, from_number, direction, duration_seconds, was_recorded, disposition, status, telnyx_call_id, telnyx_session_id',
      );

      const endedAt = new Date().toISOString();
      const hangupCause = payload.hangup_cause ?? null;

      let durationSeconds: number | null = null;
      if (payload.duration_millis) {
        durationSeconds = Math.round(payload.duration_millis / 1000);
      } else if (payload.duration_seconds) {
        durationSeconds = payload.duration_seconds;
      } else if (callRow?.answered_at) {
        durationSeconds = Math.round(
          (new Date(endedAt).getTime() - new Date(callRow.answered_at).getTime()) / 1000,
        );
      }

      console.log('[WEBHOOK] call.hangup — cause:', hangupCause, '| duration:', durationSeconds, 's');

      if (callRow) {
        const isVoicemail =
          callRow.disposition === 'voicemail' || callRow.status === 'voicemail';
        // Only the caller's (PSTN) leg ending ends the inbound call. Hangups of
        // other legs sharing the session must not finalize it.
        const isCallerLeg =
          !callRow.telnyx_call_id || !callControlId || callRow.telnyx_call_id === callControlId;
        let inboundStillRinging =
          callRow.direction === 'inbound'
          && !callRow.answered_at
          && !isVoicemail
          && (callRow.status === 'ringing' || callRow.status === null);

        if (inboundStillRinging && !isCallerLeg) {
          // e.g. one of several simultaneously-ringing browser legs stopped:
          // the caller is still ringing, so this is not a missed call (yet).
          console.log('[INBOUND] non-caller leg ended while ringing — call still live:', {
            call_id: callRow.id,
            leg: callControlId,
          });
          return;
        }

        // Native browser answers are logged by the browser under its own call
        // id; if that answered row exists, this was not a missed call.
        const browserReportedMiss =
          callRow.direction === 'inbound' && !callRow.answered_at && callRow.status === 'no_answer';
        const nativeAnswered = inboundStillRinging || (browserReportedMiss && isCallerLeg)
          ? await findNativeAnsweredSibling(supabase, callRow.id)
          : null;
        if (nativeAnswered) {
          inboundStillRinging = false;
          console.log('[INBOUND] caller leg ended — answered natively in browser:', {
            call_id: callRow.id,
            browser_row: nativeAnswered.id,
          });
        }

        if (nativeAnswered) {
          await supabase
            .from('calls')
            .update({
              status: 'completed',
              answered_at: nativeAnswered.answered_at,
              user_id: nativeAnswered.user_id,
              ended_at: endedAt,
              hangup_cause: hangupCause,
              ...(durationSeconds !== null ? { duration_seconds: durationSeconds } : {}),
            })
            .eq('id', callRow.id);
        } else if (inboundStillRinging) {
          await supabase
            .from('calls')
            .update({
              disposition: 'missed',
              status: 'missed',
              ended_at: endedAt,
              hangup_cause: hangupCause,
              duration_seconds: null,
            })
            .eq('id', callRow.id);
        } else if (isVoicemail) {
          await supabase
            .from('calls')
            .update({
              status: 'voicemail',
              disposition: 'voicemail',
              ended_at: endedAt,
              hangup_cause: hangupCause,
              ...(durationSeconds !== null ? { duration_seconds: durationSeconds } : {}),
            })
            .eq('id', callRow.id);
        } else if (callRow.direction === 'inbound' && callRow.status === 'forwarded') {
          // Forwarded to the owner's phone (forward mode or the no-agent
          // fallback): the call left our hands — keep it 'forwarded' instead
          // of mislabelling it 'missed'.
          await supabase
            .from('calls')
            .update({
              status: 'forwarded',
              disposition: callRow.disposition ?? 'forwarded',
              ended_at: endedAt,
              hangup_cause: hangupCause,
              ...(durationSeconds !== null ? { duration_seconds: durationSeconds } : {}),
            })
            .eq('id', callRow.id);
        } else if (callRow.direction === 'inbound' && !callRow.answered_at) {
          await supabase
            .from('calls')
            .update({
              disposition: 'missed',
              status: 'missed',
              ended_at: endedAt,
              hangup_cause: hangupCause,
              duration_seconds: null,
            })
            .eq('id', callRow.id);

          const pstnControlId = callRow.telnyx_call_id as string | null;
          if (pstnControlId && callControlId === pstnControlId) {
            await finalizeInboundMissed(supabase, pstnControlId);
          }

          // The browser already reported this ring as unanswered
          // (/api/calls/log → 'no_answer') before the caller hung up, so the
          // ringing branch above never ran — notify the owner here instead.
          if (browserReportedMiss && isCallerLeg) {
            await notifyMissedInbound(supabase, callRow);
            console.log('[INBOUND] Missed call logged (browser-reported):', callRow.from_number);
          }
        } else {
          await supabase
            .from('calls')
            .update({
              status: 'completed',
              ended_at: endedAt,
              hangup_cause: hangupCause,
              ...(durationSeconds !== null ? { duration_seconds: durationSeconds } : {}),
            })
            .eq('id', callRow.id);

          if (callRow.direction === 'inbound' && callRow.answered_at) {
            console.log('[INBOUND-COMPLETED]', {
              call_id: callRow.id,
              session: callRow.telnyx_session_id,
              duration_seconds: durationSeconds,
            });
          }
        }

        if (callRow.lead_id) {
          await supabase.from('leads').update({ last_called_at: endedAt }).eq('id', callRow.lead_id);
        }

        const durStr = durationSeconds
          ? `${Math.floor(durationSeconds / 60)}:${String(durationSeconds % 60).padStart(2, '0')}`
          : null;
        await supabase.from('activities').insert({
          user_id: callRow.user_id,
          type: 'call',
          lead_id: callRow.lead_id ?? null,
          description: durStr ? `Call ended — ${durStr}` : `Call ended${hangupCause ? ` (${hangupCause})` : ''}`,
          metadata: { event: 'call.hangup', call_id: callRow.id, duration_seconds: durationSeconds, hangup_cause: hangupCause },
        }).maybeSingle();

        if (inboundStillRinging) {
          const pstnControlId = callRow.telnyx_call_id as string | null;
          if (pstnControlId && callControlId === pstnControlId) {
            await finalizeInboundMissed(supabase, pstnControlId);
            await logInboundCallStep(supabase, pstnControlId, 'missed');
          }

          await notifyMissedInbound(supabase, callRow);
          console.log('[INBOUND] Missed call logged:', callRow.from_number);
        }
      } else {
        // findCall returned null — try direct lookup by telnyx_call_id for inbound calls
        if (callControlId) {
          const { data: inboundRow } = await supabase
            .from('calls')
            .select('id, user_id, lead_id, answered_at, direction, from_number, status, disposition')
            .eq('telnyx_call_id', callControlId)
            .maybeSingle();

          if (inboundRow) {
            const isVm =
              inboundRow.disposition === 'voicemail' || inboundRow.status === 'voicemail';
            const missedInbound =
              inboundRow.direction === 'inbound' && !inboundRow.answered_at && !isVm;

            await supabase
              .from('calls')
              .update({
                status: isVm ? 'voicemail' : missedInbound ? 'missed' : 'completed',
                disposition: isVm
                  ? 'voicemail'
                  : missedInbound
                    ? 'missed'
                    : inboundRow.disposition,
                ended_at: endedAt,
                hangup_cause: hangupCause,
                ...(durationSeconds !== null && !missedInbound
                  ? { duration_seconds: durationSeconds }
                  : { duration_seconds: isVm ? durationSeconds : null }),
              })
              .eq('id', inboundRow.id);

            if (missedInbound) {
              await notifyMissedInbound(supabase, {
                id: inboundRow.id as string,
                user_id: inboundRow.user_id as string,
                from_number: (inboundRow.from_number as string | null) ?? null,
                lead_id: (inboundRow.lead_id as string | null) ?? null,
              });
              console.log('[INBOUND] Missed call (fallback path):', inboundRow.from_number);
            }
            console.log('[WEBHOOK] call.hangup — resolved via telnyx_call_id fallback:', inboundRow.id);
          } else {
            // Last resort: blind update by control id
            await supabase
              .from('calls')
              .update({ status: 'completed', ended_at: endedAt, hangup_cause: hangupCause })
              .eq('telnyx_call_id', callControlId);
            console.warn('[WEBHOOK] call.hangup — call not found, updated by control id');
          }
        }
      }
    }

    // ── call.recording.saved ─────────────────────────────────────────────────
    else if (event_type === 'call.recording.saved') {
      console.log('[REC-B] FULL payload:', JSON.stringify(payload).slice(0, 1500));

      const recordingUrl = resolveRecordingUrl(payload);

      console.log('[REC-B] recording.saved fired. session:', callSessionId,
        '| public_urls:', JSON.stringify(payload.public_recording_urls),
        '| private_urls:', JSON.stringify(payload.recording_urls),
        '| resolved url:', recordingUrl);

      if (!recordingUrl) {
        console.error('[REC-B] NO recording URL in payload — both recording_urls and public_recording_urls are empty. Full payload:', JSON.stringify(payload));
        return;
      }

      const callRow = await findCall(supabase, callSessionId, callControlId);
      if (!callRow) {
        console.error('[REC-B] Call not found. session:', callSessionId, '| control:', callControlId);
        return;
      }

      // The message is over: end the call, or a silent caller keeps the line open and paid for.
      if (callRow.direction === 'inbound' && callControlId) {
        const { data: now } = await supabase.from('calls').select('status').eq('id', callRow.id).maybeSingle();
        if (now?.status === 'voicemail') {
          const { hangupProviderCall } = await import('@/lib/telephony/telnyx/outbound');
          await hangupProviderCall(callControlId).catch(() => undefined);
        }
      }

      await handleCallRecordingSaved(supabase, callRow, payload, recordingUrl);
    }

    // ── call.bridged ────────────────────────────────────────────────────────
    // Fires on the original PSTN leg when a SIP-transfer Leg B connects.
    // This is the media-plane confirmation for inbound: the caller and the
    // agent leg are joined — clear any pending media watchdog for the call.
    else if (event_type === 'call.bridged') {
      if (callControlId) {
        await logInboundCallStep(supabase, callControlId, 'call_bridged');

        const { data: bridgedInbound } = await supabase
          .from('calls')
          .select('id')
          .eq('telnyx_call_id', callControlId)
          .eq('direction', 'inbound')
          .maybeSingle();

        if (bridgedInbound?.id) {
          await supabase
            .from('calls')
            .update({
              leg_b_status: 'bridged',
              media_watchdog_deadline: null,
            })
            .eq('id', bridgedInbound.id);
          console.log('[INBOUND] media bridged — watchdog cleared:', callControlId);
        }
      }
    }

    // ── call.speak.ended ───────────────────────────────────────────────────
    // Cloud-first hunt: the greeting finished — start the looping hold-music
    // bed so the caller never sits in silence while we hunt the agent.
    // ensureHoldAudio is idempotent per hunt (call_events marker).
    else if (event_type === 'call.speak.ended') {
      if (callControlId) {
        const { ensureHoldAudio } = await import('@/lib/telephony/telnyx/cloud-hunt');
        await ensureHoldAudio(supabase, callControlId);
      }
    }

    // ── call.playback.ended ────────────────────────────────────────────────
    // Backstop: if the hold loop ended mid-hunt (interrupted), restart it.
    // The restart is time-guarded inside restartHoldAudioIfHunting.
    else if (event_type === 'call.playback.ended') {
      if (callControlId) {
        const { restartHoldAudioIfHunting } = await import('@/lib/telephony/telnyx/cloud-hunt');
        await restartHoldAudioIfHunting(supabase, callControlId);
      }
    }

    // ── other events ─────────────────────────────────────────────────────────
    else {
      console.log('[WEBHOOK] Unhandled event:', event_type);
    }
  } catch (error) {
    voiceLog.error(
      {
        service: 'telnyx-webhook',
        error: error instanceof Error ? error.message : String(error),
      },
      'Webhook background error',
    );
  }
}


export async function processVoiceWebhookEvent(
  eventLogId: string,
  payload: Record<string, unknown>,
  answerMeta: FastAnswerResult | null = null,
): Promise<void> {
  const receivedAt = new Date().toISOString();
  try {
    await processTelnyxWebhookBackground(
      payload as unknown as Parameters<typeof processTelnyxWebhookBackground>[0],
      receivedAt,
      answerMeta,
    );
    await markWebhookProcessed(eventLogId, 'processed');
  } catch (error) {
    console.error('[telephony/voice] processor error:', error);
    await markWebhookProcessed(
      eventLogId,
      'failed',
      error instanceof Error ? error.message : 'processor_failed',
    );
  }
}
