/**
 * The user's own line in a session with several calls at once.
 *
 * It is opened once, when the session starts, and stays open until it ends. Whoever picks up is joined to it at once,
 * so nobody says "hello" into silence while a browser is still being rung. When a person hangs up, the line is kept
 * and waits for the next one.
 */
import { trialCallerNumber } from '@/lib/v2/trial-number';
import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveInboundBrowserCredential } from '@/lib/inbound/browser-credential';
import { dialVoiceLeg } from '@/lib/inbound/telnyx-actions';
import { createServiceClient } from '@/lib/supabase/service';
import { getActiveCallControlAppId } from '@/lib/voice/configure-connection';
import { hangupCallControl } from './agent-bridge';
import { bringTogether, openRoom, roomsOn } from './room';

/** Kept in the session's settings. `key` is made by the browser, so it knows its own line when it rings. `room` is there when messages are left. */
export interface OpenLine { key: string; id: string; ready: boolean; room?: string }
type WithLine = { queue_config?: unknown };

export const LINE_KEY = /^[0-9a-f-]{36}$/i;
/** The line ends by itself after this long, whatever happens. */
const MAX_LINE_SECONDS = 3 * 60 * 60;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function lineOf(session: WithLine | null | undefined): OpenLine | null {
  const line = (session?.queue_config as { line?: Partial<OpenLine> } | null | undefined)?.line;
  return line && typeof line.id === 'string' && typeof line.key === 'string' ? { key: line.key, id: line.id, ready: line.ready === true, ...(typeof line.room === 'string' ? { room: line.room } : {}) } : null;
}

/** Whoever picks up can be put through before it is known who they are: nothing has to be left on a voicemail, or the line has a room. */
export function joinsAtOnce(session: (WithLine & { vm_drop_enabled?: boolean | null }) | null | undefined): boolean {
  const line = lineOf(session);
  return Boolean(line && (!session?.vm_drop_enabled || line.room));
}

async function saveLine(supabase: SupabaseClient, sessionId: string, change: (now: OpenLine | null) => OpenLine | null | undefined): Promise<void> {
  const { data } = await supabase.from('parallel_dial_sessions').select('queue_config').eq('id', sessionId).maybeSingle();
  const next = change(lineOf(data));
  if (next === undefined) return;
  const { error } = await supabase.from('parallel_dial_sessions').update({ queue_config: { ...((data?.queue_config as object | null) ?? {}), line: next } }).eq('id', sessionId);
  if (error) console.error('[LINE] not saved:', error.message);
}

/** Ring the browser that started the session. It picks up by itself. False when it could not be rung. */
export async function openLine(supabase: SupabaseClient, session: { id: string; user_id: string }, key: string, fromNumber: string | null): Promise<boolean> {
  if (!LINE_KEY.test(key) || !fromNumber) return false;
  const [app, credential] = await Promise.all([getActiveCallControlAppId(), resolveInboundBrowserCredential(supabase, session.user_id)]);
  if (!app || !credential) { console.warn('[LINE] nothing to ring | session:', session.id); return false; }
  const rung = await dialVoiceLeg({
    connectionId: app, to: `sip:${credential.sipUsername}@sip.telnyx.com`, from: fromNumber, timeoutSecs: 30, timeLimitSecs: MAX_LINE_SECONDS,
    headers: [{ name: 'X-GD-Line', value: key }],
    clientState: { gd_agent_line: true, parallel_session_id: session.id, user_id: session.user_id, line_key: key },
  });
  if (!rung.ok || !rung.call_control_id) { console.error('[LINE] not opened:', rung.status, rung.detail); return false; }
  const id = rung.call_control_id;
  await saveLine(supabase, session.id, (now) => (now?.id === id ? undefined : { key, id, ready: false }));
  return true;
}

/** Open the line when the session has none: at the start, or after the browser lost it. */
export async function ensureLine(supabase: SupabaseClient, session: { id: string; user_id: string } & WithLine, key: unknown): Promise<boolean> {
  if (typeof key !== 'string' || !LINE_KEY.test(key)) return false;
  if (lineOf(session)?.key === key) return true;
  const { data: number } = await supabase.from('purchased_numbers').select('phone_number').eq('user_id', session.user_id).neq('status', 'released').order('is_default', { ascending: false }).limit(1).maybeSingle();
  try {
    return await openLine(supabase, session, key, (number?.phone_number as string | undefined) ?? await trialCallerNumber(supabase, session.user_id));
  } catch (err) {
    console.error('[LINE] not opened:', err);
    return false;
  }
}

/** The browser picked up its line. */
export async function lineAnswered(supabase: SupabaseClient, sessionId: string, key: string, id: string): Promise<void> {
  const { data: session } = await supabase.from('parallel_dial_sessions').select('user_id, vm_drop_enabled').eq('id', sessionId).maybeSingle();
  if (!session?.vm_drop_enabled || !roomsOn(session.user_id as string)) { await saveLine(supabase, sessionId, () => ({ key, id, ready: true })); return; }
  // Written down first: if the browser is closed while the room is made, the line stays gone.
  await saveLine(supabase, sessionId, () => ({ key, id, ready: false }));
  const room = await openRoom(id, key);
  await saveLine(supabase, sessionId, (now) => (now?.id === id ? { key, id, ready: true, ...(room ? { room } : {}) } : undefined));
}

/** The line is gone: the browser was closed or lost its connection. */
export async function lineEnded(supabase: SupabaseClient, sessionId: string, id: string): Promise<void> {
  await saveLine(supabase, sessionId, (now) => (now?.id === id ? null : undefined));
}

/** The session's line once it can carry sound. Someone may pick up while it is still being opened. */
async function readyLine(supabase: SupabaseClient, session: { id: string } & WithLine): Promise<OpenLine | null> {
  let line = lineOf(session);
  for (let i = 0; line && !line.ready && i < 24; i += 1) {
    await wait(250);
    const { data } = await supabase.from('parallel_dial_sessions').select('queue_config').eq('id', session.id).maybeSingle();
    line = lineOf(data);
  }
  return line?.ready ? line : null;
}

/** Join a picked-up call to the open line. The line is kept when that call ends. */
export async function joinLine(supabase: SupabaseClient, session: { id: string } & WithLine, callControlId: string): Promise<OpenLine | null> {
  const line = await readyLine(supabase, session);
  if (!line) return null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (await bringTogether(line, callControlId)) return line;
    // The call before this one may be ending at this very moment.
    if (attempt === 0) await wait(250);
  }
  return null;
}

export async function closeLine(line: OpenLine | null): Promise<void> {
  if (line) await hangupCallControl(line.id);
}

export async function closeSessionLine(supabase: SupabaseClient, sessionId: string): Promise<void> {
  const { data } = await supabase.from('parallel_dial_sessions').select('queue_config').eq('id', sessionId).maybeSingle();
  await closeLine(lineOf(data));
}

export type LineNews =
  | { type: 'on'; leg: string; call: string | null; control: string; phone: string; name: string | null }
  /** Why the call left the line: a voicemail, they hung up before it was clear who they are, or the talk is over. */
  | { type: 'off'; leg: string; why: 'voicemail' | 'gone' | 'ended' };

/** Tell the browser at once who is on the line. It also asks by itself every second or so, in case this is lost. */
export async function tellLine(key: string, news: LineNews): Promise<void> {
  const service = createServiceClient();
  if (!service) return;
  const channel = service.channel(`line:${key}`);
  try {
    const sent = await channel.send({ type: 'broadcast', event: 'line', payload: news });
    if (sent !== 'ok') console.error('[LINE] not told:', sent);
  } catch (err) {
    console.error('[LINE] not told:', err);
  } finally {
    await service.removeChannel(channel);
  }
}
