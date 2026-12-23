import type { SupabaseClient } from '@supabase/supabase-js';
import { callResult, contactLabel, mergeLegs, type CallRowLite } from '@/lib/v2/call-view';
import { inboxThreads, type InboxCall, type InboxThread } from '@/lib/v2/inbox-view';

/** Callers of the last 14 days who still wait for you. The menu badge and Home both use this, so they always agree. */
export async function waitingCallers(supabase: SupabaseClient, userId: string): Promise<{ list: Array<InboxThread<InboxCall>> } | { error: string }> {
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from('calls')
    .select('id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at, started_at, lead_id, handled_at, leads:lead_id (name, company)')
    .eq('user_id', userId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(1500);
  if (error) return { error: error.message };
  const calls = mergeLegs((data ?? []) as unknown as CallRowLite[]).map((row) => ({
    id: row.id,
    contact: contactLabel(row),
    number: (row.direction === 'inbound' ? row.from_number : row.to_number) ?? null,
    direction: row.direction === 'inbound' ? 'incoming' as const : 'outgoing' as const,
    result: callResult(row),
    at: row.started_at ?? row.created_at,
    handled: Boolean((row as CallRowLite & { handled_at?: string | null }).handled_at),
  }));
  return { list: inboxThreads(calls).filter((t) => t.waiting) };
}
