import { NextRequest, NextResponse } from 'next/server';
import { waitUntil } from '@vercel/functions';
import {
  extractCallControlId,
  extractEventType,
  logWebhookEvent,
} from '@/lib/telephony/telnyx/webhook-log';
import { verifyWebhookSignature } from '@/lib/telephony/telnyx/signatures';
import { processVoiceWebhookEvent } from '@/lib/telephony/telnyx/voice-webhook-processor';
import {
  isBridgeLegClientState,
  sendTelnyxAnswerFast,
  skippedAnswerResult,
  type FastAnswerResult,
} from '@/lib/telnyx/fast-answer';
import { isExplicitOutboundTelnyxPayload } from '@/lib/telephony/telnyx/payload-utils';

import { decodeClientState } from '@/lib/inbound/telnyx-actions';
import { answeredQuickly } from '@/lib/parallel-dial/handle-answered';
import { createServiceClient } from '@/lib/supabase/service';
import { passWordsOn } from '@/lib/v2/live-words-server';
import { saveReceptionist } from '@/lib/v2/receptionist-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// The cloud-first inbound hunt runs short event-driven phases in the
// background of this route (answer, dial legs, voicemail greeting) — allow
// headroom beyond the default function timeout.
export const maxDuration = 60;

function readClientState(payload: Record<string, unknown>): string | undefined {
  const data = payload.data as Record<string, unknown> | undefined;
  const inner = (data?.payload as Record<string, unknown> | undefined) ?? {};
  return typeof inner.client_state === 'string' ? inner.client_state : undefined;
}

async function joinAtOnce(payload: Record<string, unknown>, callControlId: string): Promise<void> {
  const state = decodeClientState(readClientState(payload));
  if (!state?.parallel_leg_id) return;
  const supabase = createServiceClient();
  if (!supabase) return;
  try {
    const at = (payload.data as Record<string, unknown> | undefined)?.occurred_at;
    await answeredQuickly(supabase, state, callControlId, typeof at === 'string' ? at : null);
  } catch (err) {
    console.error('[LINE] quick join failed:', err);
  }
}

export async function POST(request: NextRequest) {
  const handlerStartMs = Date.now();
  const rawBody = await request.text();
  const signature = request.headers.get('telnyx-signature-ed25519')
    ?? request.headers.get('x-telnyx-signature');
  const timestamp = request.headers.get('telnyx-timestamp')
    ?? request.headers.get('x-telnyx-timestamp');

  const verified = verifyWebhookSignature(rawBody, signature, timestamp);
  if (!verified.ok) {
    console.error('[telephony/webhook/voice] signature rejected:', verified.reason);
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  const eventType = extractEventType(payload);
  const callControlId = extractCallControlId(payload);
  let answerMeta: FastAnswerResult | null = null;

  // Words of a live call go straight to the screen. They are not logged and not stored.
  if (eventType === 'call.transcription') {
    waitUntil(passWordsOn(callControlId, payload).catch((err) => console.error('[live-words] failed:', err)));
    return NextResponse.json({ received: true });
  }

  // A manager listening to a colleague is not a call of its own: nothing is answered, saved or billed for it.
  if (decodeClientState(readClientState(payload))?.gd_listen) return NextResponse.json({ received: true });

  // The receptionist's conversation: saved on the call's record, then the call is ended.
  if (eventType === 'call.ai_gather.ended' || eventType === 'call.ai_gather.message_history_updated' || eventType === 'call.ai_gather.partial_results') {
    if (eventType !== 'call.ai_gather.partial_results') waitUntil(saveReceptionist(eventType, callControlId, payload).catch((err) => console.error('[receptionist] failed:', err)));
    return NextResponse.json({ received: true });
  }

  console.log('[INBOUND-WEBHOOK-RECEIVED]', eventType, callControlId ?? 'no-control-id');

  // Someone picked up in a round of several calls: join them to the user's open line before anything else.
  const joined = eventType === 'call.answered' && callControlId ? joinAtOnce(payload, callControlId) : null;

  if (eventType === 'call.initiated' && callControlId) {
    if (isBridgeLegClientState(readClientState(payload))) {
      answerMeta = skippedAnswerResult('bridge_leg');
    } else if (isExplicitOutboundTelnyxPayload(payload)) {
      answerMeta = await sendTelnyxAnswerFast(callControlId);
      console.log(
        `[telephony/webhook/voice] ANSWER_SENT +${Date.now() - handlerStartMs}ms ok=${answerMeta.ok}`,
      );
    } else {
      answerMeta = skippedAnswerResult('inbound_no_auto_answer');
      console.log('[INBOUND-AUTO-ANSWER-BLOCKED]', {
        call_control_id: callControlId,
        direction: payload.data ? (payload.data as Record<string, unknown>).payload : null,
      });
    }
  }

  const eventLogId = await logWebhookEvent({
    channel: 'voice',
    eventType,
    payload,
    providerEventId: typeof payload.id === 'string' ? payload.id : null,
    callControlId,
  });

  if (eventLogId) {
    waitUntil(Promise.resolve(joined).then(() => processVoiceWebhookEvent(eventLogId, payload, answerMeta)));
  } else if (joined) {
    waitUntil(joined);
  }

  return NextResponse.json({ received: true });
}
