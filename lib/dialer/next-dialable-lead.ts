import type { SupabaseClient } from '@supabase/supabase-js';
import { checkDialAllowed } from '@/lib/compliance/dial-guard';
import { fetchDialerQueueLeads, type DialerQueueConfig } from '@/lib/dialer/queue-query';

type QueueLead = { id: string; phone: string; dnc?: boolean | null; status?: string | null };

const MAX_GUARD_SKIPS = 25;

/**
 * Next lead that passes the compliance guard (DNC + calling hours).
 * Forces the timezone-safe post-filter so out-of-hours leads are skipped in
 * bulk, then re-checks each candidate with the guard (catches e.g. a number
 * that is DNC on another lead) and skips blocked ones, up to MAX_GUARD_SKIPS.
 */
export async function fetchNextDialableLead(
  supabase: SupabaseClient,
  userId: string,
  queueConfig: DialerQueueConfig,
): Promise<{ lead: QueueLead | null; skippedIds: string[]; error: unknown }> {
  const skippedIds: string[] = [];
  const baseExclude = queueConfig.excludeIds ?? [];

  for (let i = 0; i <= MAX_GUARD_SKIPS; i += 1) {
    const { data, error } = await fetchDialerQueueLeads(supabase, userId, {
      ...queueConfig,
      filters: { ...queueConfig.filters, tzSafe: true },
      excludeIds: [...baseExclude, ...skippedIds],
      limit: 1,
      offset: 0,
    });
    if (error) return { lead: null, skippedIds, error };

    const lead = (data?.[0] ?? null) as QueueLead | null;
    if (!lead) return { lead: null, skippedIds, error: null };

    const decision = await checkDialAllowed(supabase, {
      userId,
      phone: lead.phone,
      leadId: lead.id,
      lead: { dnc: lead.dnc, status: lead.status },
    });
    if (decision.allowed) return { lead, skippedIds, error: null };
    // Nothing is known about this person yet, so they are not skipped.
    if (decision.reason === 'unchecked') return { lead: null, skippedIds, error: new Error(decision.message) };
    skippedIds.push(lead.id);
  }

  return { lead: null, skippedIds, error: null };
}
