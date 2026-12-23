/**
 * Sending and storing text messages for the version 2 app.
 * Internal only: nothing from the provider is shown to users as-is.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { telephonyRequest, TelephonyHttpError } from '@/lib/telephony/telnyx/http';
import { readMessagingProfileId, readSmsWebhookUrl } from '@/lib/telephony/telnyx/env';
import { MAX_TEXT_LENGTH, ruleMessage, textingRule, withStopLine } from '@/lib/v2/texting-rules';
import { phoneInfo } from '@/lib/v2/phone-info';

export const missingTable = (code?: string) => code === '42P01' || code === 'PGRST205';

export type SendResult =
  | { ok: true; id: string | null; from: string; body: string }
  | { ok: false; status: number; error: string };

interface OwnNumber { phone_number: string; telnyx_number_id: string | null; is_default: boolean | null }

/** Lets a number of ours send and receive texts. Safe to call again. */
export async function turnOnTexting(providerNumberId: string | null): Promise<boolean> {
  const profile = readMessagingProfileId();
  if (!providerNumberId || !profile) return false;
  try {
    await telephonyRequest(`/phone_numbers/${encodeURIComponent(providerNumberId)}/messaging`, {
      method: 'PATCH', body: JSON.stringify({ messaging_profile_id: profile }),
    });
    return true;
  } catch (err) {
    console.error('[texting] could not turn on texting for a number:', providerNumberId, err instanceof TelephonyHttpError ? `${err.status} ${err.body.slice(0, 300)}` : err);
    return false;
  }
}

/** The number to text from: the one asked for, else one in the other person's country, else the main one. */
function pickNumber(own: OwnNumber[], to: string, asked: string | null): OwnNumber | null {
  if (asked) return own.find((n) => n.phone_number === asked) ?? null;
  const country = phoneInfo(to).country;
  return own.find((n) => phoneInfo(n.phone_number).country === country && n.is_default)
    ?? own.find((n) => phoneInfo(n.phone_number).country === country)
    ?? own.find((n) => n.is_default) ?? own[0] ?? null;
}

/** `service` is the server's own database client: users cannot write messages themselves. */
export async function sendText(
  service: SupabaseClient, userId: string, input: { to: string; body: string; from?: string | null },
): Promise<SendResult> {
  const body = input.body.trim();
  if (!body) return { ok: false, status: 400, error: 'Write a message first.' };
  if (body.length > MAX_TEXT_LENGTH) return { ok: false, status: 400, error: `Keep the message under ${MAX_TEXT_LENGTH} characters.` };
  if (!readMessagingProfileId()) return { ok: false, status: 503, error: 'Texting is not switched on yet.' };

  const { data: numbers } = await service
    .from('purchased_numbers').select('phone_number, telnyx_number_id, is_default')
    .eq('user_id', userId).eq('status', 'active');
  const own = (numbers ?? []) as OwnNumber[];
  if (own.length === 0) return { ok: false, status: 422, error: 'You need a phone number to text from. Get one in Settings, Numbers.' };
  const from = pickNumber(own, input.to, input.from ?? null);
  if (!from) return { ok: false, status: 422, error: 'That is not one of your numbers.' };
  if (own.some((n) => n.phone_number === input.to)) return { ok: false, status: 422, error: 'This is one of your own numbers.' };

  const { data: reg } = await service.from('messaging_registrations').select('status').eq('user_id', userId).maybeSingle();
  const rule = textingRule(from.phone_number, input.to, reg?.status === 'approved');
  if (!rule.allowed) return { ok: false, status: rule.why === 'bad_number' ? 400 : 403, error: ruleMessage(rule) };

  const { data: stopped } = await service.from('text_opt_outs').select('phone').eq('user_id', userId).eq('phone', input.to).maybeSingle();
  if (stopped) return { ok: false, status: 403, error: 'This person asked not to be texted. They can text START to hear from you again.' };
  const { data: lead } = await service.from('leads').select('id, dnc').eq('user_id', userId).eq('phone', input.to).is('deleted_at', null).limit(1).maybeSingle();
  if (lead?.dnc) return { ok: false, status: 403, error: 'This lead is marked Do not call, so texts are off too.' };

  const { count: before, error: countError } = await service
    .from('text_messages').select('id', { count: 'exact', head: true })
    .eq('user_id', userId).eq('their_number', input.to).eq('direction', 'outgoing');
  if (countError) return { ok: false, status: missingTable(countError.code) ? 503 : 500, error: missingTable(countError.code) ? 'Texting is not switched on yet.' : 'We could not send that. Try again.' };
  const { count: fromBefore } = await service
    .from('text_messages').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('our_number', from.phone_number);
  if (!fromBefore) await turnOnTexting(from.telnyx_number_id);

  const text = withStopLine(body, !before);
  const { data: row, error: insertError } = await service.from('text_messages').insert({
    user_id: userId, lead_id: lead?.id ?? null, direction: 'outgoing',
    our_number: from.phone_number, their_number: input.to, body: text, status: 'queued',
  }).select('id').single();
  if (insertError || !row) {
    console.error('[texting] save failed:', insertError?.message);
    return { ok: false, status: 500, error: 'We could not send that. Try again.' };
  }

  const webhook = readSmsWebhookUrl();
  try {
    const sent = await telephonyRequest<{ data?: { id?: string } }>('/messages', {
      method: 'POST',
      body: JSON.stringify({
        from: from.phone_number, to: input.to, text, messaging_profile_id: readMessagingProfileId(),
        ...(webhook ? { webhook_url: webhook, webhook_failover_url: webhook } : {}),
      }),
    });
    await service.from('text_messages')
      .update({ status: 'sent', provider_message_id: sent.data?.id ?? null, updated_at: new Date().toISOString() }).eq('id', row.id);
    return { ok: true, id: row.id as string, from: from.phone_number, body: text };
  } catch (err) {
    console.error('[texting] provider refused:', err instanceof TelephonyHttpError ? `${err.status} ${err.body.slice(0, 500)}` : err);
    await service.from('text_messages')
      .update({ status: 'failed', fail_reason: 'not_accepted', updated_at: new Date().toISOString() }).eq('id', row.id);
    return { ok: false, status: 502, error: 'The message was not accepted for delivery. Check the number and try again.' };
  }
}
