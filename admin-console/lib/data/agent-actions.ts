'use server';

/**
 * AI Team decisions. Every action re-checks the founder session. A decision
 * only changes the finding's status and logs it in its thread: nothing is
 * sent to a customer and nothing in the product changes.
 */
import { revalidatePath } from 'next/cache';
import { forget } from '@/lib/data/soft';
import { adminContext, writeError, type ActionResult } from '@/lib/data/db';
import { decide, explainFinding, isDecisionAction, type FindingRow } from '@/lib/logic/agents';
import { isSnoozeKey, parseCustomSnooze, snoozeUntil } from '@/lib/logic/snooze';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refresh() {
  forget('agents:');
  revalidatePath('/', 'layout');
}

/**
 * `action`: approve | reject | snooze | info | done | reopen.
 * Snooze takes a key (1h … 1y) or "custom" with `customAt`.
 */
export async function decideFinding(id: string, action: string, snooze?: { option: string; customAt?: string }): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'This suggestion is a live preview. Run the agents migration to store decisions.' };
  if (!isDecisionAction(action)) return { ok: false, error: 'Unknown decision.' };

  const { data, error: readErr } = await ctx.db
    .from('admin_agent_findings')
    .select('id, agent, kind, status, snoozed_until, evidence, confidence, proposal, updated_at')
    .eq('id', id)
    .single();
  if (readErr || !data) return { ok: false, error: readErr ? writeError(readErr, 'admin_agent_findings') : 'Unknown suggestion.' };
  const row = data as Pick<FindingRow, 'id' | 'agent' | 'kind' | 'status' | 'snoozed_until' | 'evidence' | 'confidence' | 'proposal' | 'updated_at'>;

  const now = Date.now();
  let until: number | undefined;
  if (action === 'snooze') {
    const opt = snooze?.option ?? '1d';
    until = (isSnoozeKey(opt) ? snoozeUntil(opt, now) : opt === 'custom' ? parseCustomSnooze(snooze?.customAt, now) : null) ?? undefined;
  }
  const res = decide(row, action, now, { until });
  if (!res.ok) return { ok: false, error: res.error };

  const { error } = await ctx.db
    .from('admin_agent_findings')
    .update({ ...res.patch, updated_at: new Date(now).toISOString() })
    .eq('id', id)
    .eq('status', row.status); // lost race → no rows; harmless
  if (error) return { ok: false, error: writeError(error, 'admin_agent_findings') };

  const messages: { finding_id: string; author: 'founder' | 'agent'; body: string }[] = [{ finding_id: id, author: 'founder', body: res.log }];
  if (action === 'info') messages.push({ finding_id: id, author: 'agent', body: explainFinding(row) });
  const { error: msgErr } = await ctx.db.from('admin_agent_messages').insert(messages);
  if (msgErr) console.error('[CONSOLE] decision log failed:', msgErr.message);

  refresh();
  return { ok: true, id };
}

/** A founder note in the finding's thread. */
export async function replyToFinding(id: string, body: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'This suggestion is a live preview. Run the agents migration first.' };
  const text = typeof body === 'string' ? body.trim().slice(0, 4000) : '';
  if (!text) return { ok: false, error: 'Write a reply first.' };
  const { error } = await ctx.db.from('admin_agent_messages').insert({ finding_id: id, author: 'founder', body: text });
  if (error) return { ok: false, error: writeError(error, 'admin_agent_messages') };
  await ctx.db.from('admin_agent_findings').update({ updated_at: new Date().toISOString() }).eq('id', id);
  refresh();
  return { ok: true, id };
}
