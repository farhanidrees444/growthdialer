import type { SupabaseClient } from '@supabase/supabase-js';
import { getAreaInfo } from '@/lib/utils/timezone';
import { createServiceClient } from '@/lib/supabase/service';
import { doNotCallOwners } from '@/lib/v2/team-server';
import { readHours, type CallingHours } from '@/lib/v2/calling-hours';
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
 * "list" is any lead of this user or their team flagged `dnc` (or status do_not_call)
 * — either the lead being dialed or any other lead with the same number.
 * Null when a lookup failed: someone who asked not to be called must not be
 * called because of an outage, so the guard then blocks the call.
 */
async function isDncForUser(supabase: SupabaseClient, input: DialGuardInput): Promise<boolean | null> {
  if (isLeadDnc(input.lead)) return true;

  if (input.leadId && input.lead === undefined) {
    const { data, error } = await supabase
      .from('leads')
      .select('dnc, status')
      .eq('id', input.leadId)
      .eq('user_id', input.userId)
      .maybeSingle();
    if (error) {
      console.error('[DIAL-GUARD] lead DNC lookup failed:', input.leadId, error.message);
      return null;
    }
    if (isLeadDnc(data)) return true;
  }

  // One list for the whole team: someone who told a colleague not to call is not called by anyone.
  const owners = await doNotCallOwners(supabase, input.userId).catch((err) => {
    console.error('[DIAL-GUARD] team lookup failed:', err);
    return null;
  });
  if (!owners) return null;
  const reader = owners.length > 1 ? createServiceClient() ?? supabase : supabase;
  const { data: matches, error: phoneErr } = await reader
    .from('leads')
    .select('id')
    .in('user_id', owners)
    .in('phone', phoneVariants(input.phone))
    .or('dnc.eq.true,status.eq.do_not_call')
    .limit(1);
  if (phoneErr) {
    console.error('[DIAL-GUARD] phone DNC lookup failed:', phoneErr.message);
    return null;
  }
  return (matches?.length ?? 0) > 0;
}

/** A short hiccup should not stop a call: the list is asked for a second time before it counts as unreadable. */
async function askTwice(supabase: SupabaseClient, input: DialGuardInput): Promise<boolean | null> {
  const first = await isDncForUser(supabase, input);
  if (first !== null) return first;
  await new Promise((done) => setTimeout(done, 300));
  return isDncForUser(supabase, input);
}

const hoursOf = new WeakMap<SupabaseClient, Promise<CallingHours | undefined>>();
/** The caller's own hours, read once per request. Without a signed-in user (a background job) the legal hours apply. */
function windowFor(supabase: SupabaseClient, userId: string): Promise<CallingHours | undefined> {
  let found = hoursOf.get(supabase);
  if (!found) {
    found = Promise.resolve(supabase.auth?.getUser?.()).then((r) => (r?.data?.user?.id === userId ? readHours(r.data.user.user_metadata) : undefined)).catch(() => undefined);
    hoursOf.set(supabase, found);
  }
  return found;
}

/**
 * Server-side outbound dial guard. Call before placing ANY outbound call
 * (manual, power, parallel, sequence). Checks:
 *  (a) Do-Not-Call (lead flag / same-number DNC lead); a list that cannot be read blocks too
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
  const dnc = sample ? false : await askTwice(supabase, input);
  const decision = evaluateDial({ dnc, sample, area: getAreaInfo(input.phone), now: input.now, window: sample || dnc ? undefined : await windowFor(supabase, input.userId) });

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
