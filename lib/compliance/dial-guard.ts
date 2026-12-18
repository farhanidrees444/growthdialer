import type { SupabaseClient } from '@supabase/supabase-js';
import { getAreaInfo } from '@/lib/utils/timezone';
import { evaluateDial, isLeadDnc, isSamplePhone, type DialDecision } from '@/lib/compliance/dial-rules';

export type { DialDecision, DialBlockReason } from '@/lib/compliance/dial-rules';
export { DIAL_BLOCK_MESSAGES } from '@/lib/compliance/dial-rules';

export interface DialGuardInput {
  /** Owner of the leads (single-user tenancy: leads are scoped by user_id). */
  userId: string;
  /** Destination phone (E.164 preferred). */
  phone: string;
  /** Lead being dialed, if known. */
  leadId?: string | null;
  /** Pre-loaded lead flags — skips the lead lookup when provided. */
  lead?: { dnc?: boolean | null; status?: string | null } | null;
  now?: Date;
}

/** Phone formats a lead row may have been stored in (imports aren't always E.164). */
function phoneVariants(phone: string): string[] {
  const digits = phone.replace(/\D/g, '');
  const out = new Set<string>([phone]);
  if (digits) {
    out.add(`+${digits}`);
    out.add(digits);
    if (digits.length === 11 && digits.startsWith('1')) out.add(digits.slice(1));
    if (digits.length === 10) {
      out.add(`+1${digits}`);
      out.add(`1${digits}`);
    }
  }
  return [...out];
}

/**
 * Do-Not-Call lookup. There is no separate workspace DNC list table, so the
 * "list" is any of this user's leads flagged `dnc` (or status do_not_call)
 * — either the lead being dialed or any other lead with the same number.
 * Lookup errors are logged and treated as not-DNC (fail open) so a transient
 * DB issue doesn't halt all dialing.
 */
async function isDncForUser(supabase: SupabaseClient, input: DialGuardInput): Promise<boolean> {
  if (isLeadDnc(input.lead)) return true;

  if (input.leadId && input.lead === undefined) {
    const { data, error } = await supabase
      .from('leads')
      .select('dnc, status')
      .eq('id', input.leadId)
      .eq('user_id', input.userId)
      .maybeSingle();
    if (error) console.error('[DIAL-GUARD] lead DNC lookup failed:', input.leadId, error.message);
    if (isLeadDnc(data)) return true;
  }

  const { data: matches, error: phoneErr } = await supabase
    .from('leads')
    .select('id')
    .eq('user_id', input.userId)
    .in('phone', phoneVariants(input.phone))
    .or('dnc.eq.true,status.eq.do_not_call')
    .limit(1);
  if (phoneErr) {
    console.error('[DIAL-GUARD] phone DNC lookup failed:', phoneErr.message);
    return false;
  }
  return (matches?.length ?? 0) > 0;
}

/**
 * Server-side outbound dial guard. Call before placing ANY outbound call
 * (manual, power, parallel, sequence). Checks:
 *  (a) Do-Not-Call (lead flag / same-number DNC lead)
 *  (b) 08:00–21:00 in the destination's local time (area-code based);
 *      unknown timezone → allowed and logged.
 *  (c) Fictional onboarding sample numbers (555-01xx) — always blocked.
 */
export async function checkDialAllowed(
  supabase: SupabaseClient,
  input: DialGuardInput,
): Promise<DialDecision> {
  const sample = isSamplePhone(input.phone);
  // Sample numbers are blocked without touching the DB.
  const dnc = sample ? false : await isDncForUser(supabase, input);
  const decision = evaluateDial({ dnc, sample, area: getAreaInfo(input.phone), now: input.now });

  if (!decision.allowed) {
    console.log('[DIAL-GUARD] blocked', {
      user: input.userId,
      lead: input.leadId ?? null,
      reason: decision.reason,
      tz: decision.timezone,
    });
  } else if (decision.unknownTimezone) {
    console.log('[DIAL-GUARD] unknown destination timezone — allowing', {
      user: input.userId,
      lead: input.leadId ?? null,
    });
  }
  return decision;
}
