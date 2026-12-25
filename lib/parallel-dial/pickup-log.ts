import type { SupabaseClient } from '@supabase/supabase-js';
import { logCallEvent } from '@/lib/webhooks/log-call-event';
import { waited } from '@/lib/v2/pickup-time';

/** One entry for each person or machine that came on a user's open line. */
export const ON_LINE = 'line.joined';
/** The table has no column for the user, so its free text column names them. */
export const ownerMark = (userId: string): string => `user:${userId}`;

/** Keep how long it took from the pickup to the user's line. */
export async function savePickup(supabase: SupabaseClient, call: { userId: string; callControlId: string; pickedUpAt: string | null; joinedAt: number }): Promise<void> {
  const ms = waited(call.pickedUpAt, call.joinedAt);
  if (ms === null || !call.pickedUpAt) return;
  console.log('[LINE] pickup to line:', ms, 'ms');
  await logCallEvent(supabase, {
    call_control_id: call.callControlId, event_type: ON_LINE, received_at: call.pickedUpAt,
    answer_sent_at: new Date(call.joinedAt).toISOString(), answer_response_time_ms: ms, telnyx_status: ownerMark(call.userId),
  });
}
