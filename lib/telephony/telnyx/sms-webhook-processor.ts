import { createServiceClient } from '@/lib/supabase/service';
import { markWebhookProcessed } from '@/lib/telephony/telnyx/webhook-log';
import { resolveOwnerForDid } from '@/lib/telephony/telnyx/inbound';
import { normalizeE164 } from '@/lib/inbound/phone';
import {
  isSmsOptOutKeyword,
  recordSmsOptOut,
  getWorkspaceMessagingProfile,
} from '@/lib/compliance/sms-gate';
import { extractEventType } from '@/lib/telephony/telnyx/webhook-log';
import { stopWord } from '@/lib/v2/texting-rules';

function readPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const data = payload.data as Record<string, unknown> | undefined;
  return (data?.payload as Record<string, unknown> | undefined) ?? {};
}

function readDeliveryStatus(inner: Record<string, unknown>): string | null {
  const to = inner.to as Array<{ status?: string }> | undefined;
  const first = to?.[0]?.status;
  if (typeof first === 'string') return first;
  const status = inner.status;
  return typeof status === 'string' ? status : null;
}

async function updateMessageStatus(
  supabase: NonNullable<ReturnType<typeof createServiceClient>>,
  messageId: string | null,
  status: string,
  errorMessage?: string | null,
): Promise<void> {
  if (!messageId) return;

  const mapped =
    status === 'delivered' ? 'delivered'
    : status === 'sent' || status === 'sending' ? 'sent'
    : status === 'delivery_failed' || status === 'failed' ? 'failed'
    : null;

  if (!mapped) return;

  // Version 2 texts. The reason a text failed stays in the server log; users see a plain status.
  if (mapped === 'failed') console.error('[texting] delivery failed:', messageId, errorMessage ?? '');
  await supabase
    .from('text_messages')
    .update({ status: mapped, fail_reason: mapped === 'failed' ? 'not_delivered' : null, updated_at: new Date().toISOString() })
    .eq('provider_message_id', messageId)
    .neq('status', 'delivered');

  await supabase
    .from('sms_messages')
    .update({
      status: mapped,
      error_message: errorMessage ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq('provider_message_id', messageId);
}

function readPhoneField(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'phone_number' in value) {
    const phone = (value as { phone_number?: string }).phone_number;
    return typeof phone === 'string' ? phone : '';
  }
  if (Array.isArray(value) && value[0]) {
    return readPhoneField(value[0]);
  }
  return '';
}

async function handleInboundMessage(
  supabase: NonNullable<ReturnType<typeof createServiceClient>>,
  inner: Record<string, unknown>,
  messageId: string | null,
): Promise<void> {
  const fromNumber = normalizeE164(readPhoneField(inner.from));
  const toNumber = normalizeE164(readPhoneField(inner.to));
  const body = typeof inner.text === 'string' ? inner.text : '';

  if (!toNumber || !fromNumber) {
    return;
  }

  // Single-user mode: the message belongs to the DID owner's user_id.
  // workspace_id is legacy (nullable) and only used for compliance lookups.
  const owner = await resolveOwnerForDid(supabase, toNumber);
  if (!owner) return;
  const { userId: ownerUserId, workspaceId } = owner;

  // Version 2 texts: store the message, and honour STOP and START at once.
  if (messageId) {
    const { data: known } = await supabase
      .from('leads').select('id').eq('user_id', ownerUserId).eq('phone', fromNumber).is('deleted_at', null).limit(1).maybeSingle();
    const { error: saveError } = await supabase.from('text_messages').upsert({
      user_id: ownerUserId, lead_id: known?.id ?? null, direction: 'incoming',
      our_number: toNumber, their_number: fromNumber, body, status: 'received',
      provider_message_id: messageId, updated_at: new Date().toISOString(),
    }, { onConflict: 'provider_message_id', ignoreDuplicates: true });
    if (saveError) console.error('[texting] incoming text not saved:', saveError.message);
    const word = stopWord(body);
    if (word === 'stop') await supabase.from('text_opt_outs').upsert({ user_id: ownerUserId, phone: fromNumber }, { onConflict: 'user_id,phone' });
    if (word === 'start') await supabase.from('text_opt_outs').delete().eq('user_id', ownerUserId).eq('phone', fromNumber);
  }

  const profile = await getWorkspaceMessagingProfile(supabase, ownerUserId);
  const keywords = profile?.opt_out_keywords ?? undefined;

  const { data: lead } = await supabase
    .from('leads')
    .select('id')
    .eq('user_id', ownerUserId)
    .eq('phone', fromNumber)
    .maybeSingle();
  const leadId = lead?.id ?? null;

  if (isSmsOptOutKeyword(body, keywords)) {
    // User-keyed opt-out ledger + lead-level flag (both checked by the send
    // path's opt-out gate).
    await recordSmsOptOut(supabase, ownerUserId, fromNumber, 'keyword');
    console.log('[telephony/sms] opt-out recorded:', fromNumber, 'owner:', ownerUserId);
  }

  if (!messageId) return;

  await supabase.from('sms_messages').upsert({
    user_id: ownerUserId,
    workspace_id: workspaceId,
    lead_id: leadId,
    direction: 'inbound',
    from_number: fromNumber,
    to_number: toNumber,
    body,
    provider_message_id: messageId,
    status: 'received',
    updated_at: new Date().toISOString(),
  }, { onConflict: 'provider_message_id' });
}

export async function processSmsWebhookEvent(
  eventLogId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const supabase = createServiceClient();
  if (!supabase) {
    await markWebhookProcessed(eventLogId, 'failed', 'service_client_unavailable');
    return;
  }

  const eventType = extractEventType(payload);
  const inner = readPayload(payload);
  const messageId = typeof inner.id === 'string' ? inner.id : null;

  try {
    if (eventType === 'message.received') {
      await handleInboundMessage(supabase, inner, messageId);
      await markWebhookProcessed(eventLogId, 'processed');
      return;
    }

    if (
      eventType === 'message.sent'
      || eventType === 'message.finalized'
      || eventType === 'message.delivery.failed'
    ) {
      const deliveryStatus = readDeliveryStatus(inner)
        ?? (eventType === 'message.delivery.failed' ? 'failed' : 'sent');
      const errors = inner.errors as Array<{ detail?: string }> | undefined;
      const errorMessage = errors?.[0]?.detail ?? null;
      await updateMessageStatus(supabase, messageId, deliveryStatus, errorMessage);
      await markWebhookProcessed(eventLogId, 'processed');
      return;
    }

    await markWebhookProcessed(eventLogId, 'ignored', `unhandled_event:${eventType}`);
  } catch (error) {
    console.error('[telephony/sms] processor error:', error);
    await markWebhookProcessed(
      eventLogId,
      'failed',
      error instanceof Error ? error.message : 'processor_failed',
    );
  }
}
