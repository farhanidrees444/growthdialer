/** Starting the receptionist on a call and saving what it heard. Internal only. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';
import { telephonyRequest, TelephonyHttpError } from '@/lib/telephony/telnyx/http';
import { CUT_SHORT, GOODBYE, MAX_TURNS, MAX_UNANSWERED, SILENT, unanswered, MESSAGE_FIELDS, clean, earlySummary, greeting, instructions, summaryOf, transcriptOf, turnsIn, deskSpent, deskUse, monthStart, MAX_BUSINESS, MAX_NOTES, type Desk, type DeskUse } from '@/lib/v2/receptionist';
import { sendPushToUser } from '@/lib/push/send';
import { planOf } from '@/lib/v2/plan-server';
import { escapeHtml, sendEmail } from '@/lib/email/send';

/** Every minute costs money, so on the free trial it is open only for the accounts named here. Paid plans have it by plan. */
const TRIAL_USERS = '03bbeb3b-0447-4db4-8fde-7a8afaac4a3f';
export function receptionistOnTrial(userId: string): boolean {
  const allowed = (process.env.RECEPTIONIST_USER_IDS || TRIAL_USERS).split(',').map((s) => s.trim());
  return allowed.includes('all') || allowed.includes(userId);
}

export interface DeskAccess { access: 'open' | 'locked'; minutes: number }

/** Whether this account has the receptionist, and the minutes a month its plan includes. */
export async function receptionistAccess(supabase: SupabaseClient, userId: string): Promise<DeskAccess> {
  const { plan, limits } = await planOf(supabase, userId);
  const open = plan === 'trial' ? receptionistOnTrial(userId) : limits.receptionist;
  return { access: open ? 'open' : 'locked', minutes: open ? limits.receptionistMinutes : 0 };
}

/** What this person's receptionist has used this month. */
export async function deskUseOf(supabase: SupabaseClient, userId: string, minutes: number, now = new Date()): Promise<DeskUse> {
  const { data, error } = await supabase
    .from('calls').select('duration_seconds, created_at, started_at, ended_at')
    .eq('user_id', userId).gte('created_at', monthStart(now).toISOString()).like('transcript', 'Receptionist:%').limit(1000);
  if (error) throw new Error(error.message);
  return deskUse(data ?? [], minutes, now);
}

/** This user's receptionist, or null when it is off, not in the plan, or has used its minutes for the month. Null means plain voicemail. */
export async function deskFor(supabase: SupabaseClient, userId: string): Promise<Desk | null> {
  const { access, minutes } = await receptionistAccess(supabase, userId);
  if (access !== 'open') return null;
  const { data } = await supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle();
  const row = data as Record<string, unknown> | null;
  if (row?.receptionist_enabled !== true) return null;
  if (deskSpent(await deskUseOf(supabase, userId, minutes))) {
    console.log('[receptionist] minutes used up this month, voicemail instead');
    return null;
  }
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
  const find = (column: string, value: string) => service.from('calls').select('id, user_id, from_number').eq(column, value).order('created_at', { ascending: false }).limit(1).maybeSingle();
  let { data: call } = await find('telnyx_call_id', controlId);
  if (!call && session) ({ data: call } = await find('telnyx_session_id', session));
  if (!call) { console.warn('[receptionist] no call for this line'); return; }

  const { data: settings } = await service.from('user_settings').select('*').eq('user_id', call.user_id as string).maybeSingle();
  const opening = greeting(clean((settings as Record<string, unknown> | null)?.receptionist_business, MAX_BUSINESS));
  const transcript = transcriptOf(payload.message_history, opening);
  const ended = eventType === 'call.ai_gather.ended';
  const final = summaryOf(payload.result);
  const callId = call.id as string;

  if (!ended) {
    // While the message is being taken, keep what the caller has said so far. A finished message is never overwritten.
    const { data: now } = await service.from('calls').select('ai_summary').eq('id', callId).maybeSingle();
    const current = typeof now?.ai_summary === 'string' ? now.ai_summary : null;
    const patch: Record<string, unknown> = { transcript };
    if (current === null || current.startsWith(CUT_SHORT) || current === SILENT) patch.ai_summary = earlySummary(payload.message_history);
    const { error } = await service.from('calls').update(patch).eq('id', callId);
    if (error) console.error('[receptionist] not saved:', error.message);
    // Nobody is there: it has spoken several times with no answer. End the call instead of talking to an empty line.
    if (unanswered(payload.message_history) >= MAX_UNANSWERED) {
      console.log('[receptionist] nobody on the line, ending the call');
      try { await action(controlId, 'hangup', {}); } catch { /* already ended */ }
      // A silent caller who hides their number leaves nothing to do, so they do not wait in the Inbox.
      if (earlySummary(payload.message_history) === SILENT && !/^\+?\d{7,15}$/.test(String(call.from_number ?? ''))) {
        await service.from('calls').update({ handled_at: new Date().toISOString() }).eq('id', callId);
      }
      return;
    }
    if (turnsIn(payload.message_history) < MAX_TURNS) return;
    console.warn('[receptionist] too many turns, ending the call');
  } else {
    const { error } = await service.from('calls').update({ transcript, ai_summary: final }).eq('id', callId);
    if (error) console.error('[receptionist] not saved:', error.message);
    await tellOwner(service, call.user_id as string, final, transcript, typeof payload.from === 'string' ? payload.from : null);
  }

  try {
    await action(controlId, 'speak', { payload: GOODBYE, voice: 'female', language: 'en-US' });
    await wait(6500);
  } catch { /* the caller has already gone */ }
  try { await action(controlId, 'hangup', {}); } catch { /* already ended */ }
  // A late update from the conversation must not replace the finished message.
  if (ended) await service.from('calls').update({ ai_summary: final }).eq('id', callId);
}

/** The owner hears about a message without opening the app: a notification on their devices and an email. Best effort. */
async function tellOwner(service: SupabaseClient, userId: string, summary: string, transcript: string, from: string | null): Promise<void> {
  try {
    const { data: settings } = await service.from('user_settings').select('missed_call_notify').eq('user_id', userId).maybeSingle();
    if (settings?.missed_call_notify === false) return;
    await sendPushToUser(service, userId, { title: 'Your receptionist took a message', body: summary.slice(0, 180), url: '/v2/inbox', ttlSeconds: 3600 }).catch(() => undefined);
    const { data: owner } = await service.auth.admin.getUserById(userId);
    const to = owner?.user?.email;
    if (!to) return;
    const lines = transcript.split('\n').map((l) => `<p style="margin:0 0 6px">${escapeHtml(l)}</p>`).join('');
    const sent = await sendEmail({
      to,
      subject: `New message: ${summary.slice(0, 90)}`,
      text: `${summary}\n\n${from && /^\+\d{7,15}$/.test(from) ? `Caller: ${from}\n\n` : ''}${transcript}\n\nOpen your Inbox: https://app.growthdialer.com/v2/inbox`,
      html: `<div style="font:15px/1.5 system-ui,sans-serif;color:#0b0b0f;max-width:560px"><p style="font-weight:600;margin:0 0 12px">${escapeHtml(summary)}</p>${from && /^\+\d{7,15}$/.test(from) ? `<p style="margin:0 0 12px;color:#5f5f6b">Caller: ${escapeHtml(from)}</p>` : ''}<div style="border:1px solid #e7e7ec;border-radius:10px;padding:14px 16px">${lines}</div><p style="margin:16px 0 0"><a href="https://app.growthdialer.com/v2/inbox" style="color:#5a49e6">Open your Inbox</a></p></div>`,
    });
    console.log('[receptionist] owner email', sent.ok ? 'sent' : sent.skipped ? 'skipped: sender not set up' : `failed: ${sent.error}`);
  } catch (err) {
    console.error('[receptionist] owner not told:', err);
  }
}
