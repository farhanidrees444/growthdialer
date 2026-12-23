/** Starting the receptionist on a call and saving what it heard. Internal only. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';
import { telephonyRequest, TelephonyHttpError } from '@/lib/telephony/telnyx/http';
import { GOODBYE, MESSAGE_FIELDS, clean, greeting, instructions, summaryOf, transcriptOf, MAX_BUSINESS, MAX_NOTES, type Desk } from '@/lib/v2/receptionist';

/** It costs money per minute: on for the owner's account first, or whoever the server settings name. */
const FIRST_USERS = '03bbeb3b-0447-4db4-8fde-7a8afaac4a3f';
export function receptionistAllowed(userId: string): boolean {
  const allowed = (process.env.RECEPTIONIST_USER_IDS || FIRST_USERS).split(',').map((s) => s.trim());
  return allowed.includes('all') || allowed.includes(userId);
}

/** This user's receptionist, or null when it is off, not allowed or not set up in the database yet. */
export async function deskFor(supabase: SupabaseClient, userId: string): Promise<Desk | null> {
  if (!receptionistAllowed(userId)) return null;
  const { data } = await supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle();
  const row = data as Record<string, unknown> | null;
  if (row?.receptionist_enabled !== true) return null;
  return { business: clean(row.receptionist_business, MAX_BUSINESS), notes: clean(row.receptionist_notes, MAX_NOTES) };
}

const action = (controlId: string, name: string, body: Record<string, unknown>) =>
  telephonyRequest(`/calls/${encodeURIComponent(controlId)}/actions/${name}`, { method: 'POST', body: JSON.stringify(body) });

/** Starts the conversation on an answered call. False means the caller should get plain voicemail instead. */
export async function startReceptionist(controlId: string, desk: Desk): Promise<boolean> {
  const base = { parameters: MESSAGE_FIELDS, greeting: greeting(desk.business), assistant: { instructions: instructions(desk) } };
  // The fuller request first; if an option is refused, the plain one.
  const tries: Array<Record<string, unknown>> = [
    { ...base, voice: 'AWS.Polly.Joanna-Neural', send_message_history_updates: true, user_response_timeout_ms: 10_000 },
    base,
  ];
  for (const body of tries) {
    try {
      await action(controlId, 'gather_using_ai', body);
      return true;
    } catch (err) {
      console.error('[receptionist] start refused:', err instanceof TelephonyHttpError ? `${err.status} ${err.body.slice(0, 300)}` : err);
    }
  }
  return false;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** What the receptionist heard goes on the call's record. On the last event it says goodbye and ends the call. */
export async function saveReceptionist(eventType: string, controlId: string | null, event: Record<string, unknown>): Promise<void> {
  const service = createServiceClient();
  const payload = ((event.data as Record<string, unknown> | undefined)?.payload ?? {}) as Record<string, unknown>;
  if (!service || !controlId) return;
  const session = typeof payload.call_session_id === 'string' ? payload.call_session_id : null;
  const find = (column: string, value: string) => service.from('calls').select('id, user_id').eq(column, value).order('created_at', { ascending: false }).limit(1).maybeSingle();
  let { data: call } = await find('telnyx_call_id', controlId);
  if (!call && session) ({ data: call } = await find('telnyx_session_id', session));
  if (!call) { console.warn('[receptionist] no call for this line'); return; }

  const { data: settings } = await service.from('user_settings').select('*').eq('user_id', call.user_id as string).maybeSingle();
  const opening = greeting(clean((settings as Record<string, unknown> | null)?.receptionist_business, MAX_BUSINESS));
  const patch: Record<string, unknown> = { transcript: transcriptOf(payload.message_history, opening) };
  const ended = eventType === 'call.ai_gather.ended';
  if (ended) patch.ai_summary = summaryOf(payload.result);
  const { error } = await service.from('calls').update(patch).eq('id', call.id as string);
  if (error) console.error('[receptionist] not saved:', error.message);
  if (!ended) return;

  try {
    await action(controlId, 'speak', { payload: GOODBYE, voice: 'female', language: 'en-US' });
    await wait(6500);
  } catch { /* the caller has already gone */ }
  try { await action(controlId, 'hangup', {}); } catch { /* already ended */ }
}
