/**
 * Server-only product-health counts for the status strip, the alert pills
 * and Paul's checks. Every number is null when its source fails (missing
 * table, timeout): the UI shows "—" and the agents skip that rule.
 */
import 'server-only';
import { cache } from 'react';
import { serviceDb } from '@/lib/data/supabase';
import { memo, soft } from '@/lib/data/soft';

const DAY_MS = 86_400_000;
const ONLINE_WINDOW_MS = 2 * 60_000;

export interface OpsHealth {
  /** Product users online in the dialer now (presence heartbeat in the last 2 minutes). */
  online: number | null;
  failedCalls24h: number | null;
  calls24h: number | null;
  failedCalls7d: number | null;
  calls7d: number | null;
  /** Webhook events that failed to process in the last 24 h. */
  webhookFailures24h: { count: number; lastError: string | null; lastAt: string | null } | null;
  /** Active sequence enrollments whose next action is more than 24 h overdue. */
  stalledSequences: number | null;
  /** Outbound texts in the last 7 days and how many failed. */
  sms7d: { sent: number; failed: number } | null;
}

type CountRes = { count: number | null; error: unknown } | null;
const cnt = (r: CountRes): number | null => (r && !r.error ? (r.count ?? 0) : null);

async function readOps(): Promise<OpsHealth> {
  const empty: OpsHealth = {
    online: null,
    failedCalls24h: null,
    calls24h: null,
    failedCalls7d: null,
    calls7d: null,
    webhookFailures24h: null,
    stalledSequences: null,
    sms7d: null,
  };
  const db = serviceDb();
  if (!db) return empty;
  const now = Date.now();
  const sig = () => AbortSignal.timeout(8_000);
  const d1 = new Date(now - DAY_MS).toISOString();
  const d7 = new Date(now - 7 * DAY_MS).toISOString();
  const head = { count: 'exact' as const, head: true };

  const [online, failed24, total24, failed7, total7, hooks, stalled, smsSent, smsFailed] = await Promise.all([
    soft(
      db
        .from('agent_presence')
        .select('agent_id', head)
        .eq('status', 'online')
        .gte('last_heartbeat_at', new Date(now - ONLINE_WINDOW_MS).toISOString())
        .abortSignal(sig()),
    ),
    soft(db.from('calls').select('id', head).eq('status', 'failed').gte('created_at', d1).abortSignal(sig())),
    soft(db.from('calls').select('id', head).gte('created_at', d1).abortSignal(sig())),
    soft(db.from('calls').select('id', head).eq('status', 'failed').gte('created_at', d7).abortSignal(sig())),
    soft(db.from('calls').select('id', head).gte('created_at', d7).abortSignal(sig())),
    soft(
      db
        .from('telephony_webhook_events')
        .select('received_at, process_error', { count: 'exact' })
        .eq('process_status', 'failed')
        .gte('received_at', d1)
        .order('received_at', { ascending: false })
        .limit(1)
        .abortSignal(sig()),
    ),
    soft(
      db
        .from('sequence_enrollments')
        .select('id', head)
        .eq('status', 'active')
        .lt('next_action_at', d1)
        .abortSignal(sig()),
    ),
    soft(db.from('sms_messages').select('id', head).eq('direction', 'outbound').gte('created_at', d7).abortSignal(sig())),
    soft(db.from('sms_messages').select('id', head).eq('direction', 'outbound').eq('status', 'failed').gte('created_at', d7).abortSignal(sig())),
  ]);

  let webhookFailures24h: OpsHealth['webhookFailures24h'] = null;
  if (hooks && !hooks.error) {
    const last = ((hooks.data ?? []) as { received_at: string; process_error: string | null }[])[0];
    webhookFailures24h = { count: hooks.count ?? 0, lastError: last?.process_error ?? null, lastAt: last?.received_at ?? null };
  }
  const sent = cnt(smsSent);
  const failedSms = cnt(smsFailed);

  return {
    online: cnt(online),
    failedCalls24h: cnt(failed24),
    calls24h: cnt(total24),
    failedCalls7d: cnt(failed7),
    calls7d: cnt(total7),
    webhookFailures24h,
    stalledSequences: cnt(stalled),
    sms7d: sent != null && failedSms != null ? { sent, failed: failedSms } : null,
  };
}

export const getOpsHealth = cache((): Promise<OpsHealth> => memo('ops', 30_000, readOps));

/** Failure % with one decimal; null without sends. */
export function smsFailurePct(sms: OpsHealth['sms7d']): number | null {
  if (!sms || sms.sent === 0) return null;
  return Math.round((sms.failed / sms.sent) * 1000) / 10;
}
