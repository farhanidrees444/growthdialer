import type { SupabaseClient } from '@supabase/supabase-js';
import { isNumberCallable } from '@/lib/numbers/billing-lifecycle';
import { TRIAL_CALLS_A_DAY, trialCallerNumber } from '@/lib/v2/trial-number';
import { getPresenceTier } from '@/lib/utils/local-presence';
import {
  DAILY_CALLER_ID_CAP,
  selectCallerNumber,
  utcDayStartIso,
} from '@/lib/dialer/caller-id-caps';

interface PurchasedNumberRow {
  phone_number: string;
  is_default: boolean;
  status: string;
  next_billing_date?: string | null;
  stripe_subscription_id?: string | null;
}

export interface CallerNumberCache {
  numbers: PurchasedNumberRow[];
  fallback: string;
  /** Outbound calls placed today (UTC day) per caller number. */
  callsToday: Record<string, number>;
  cap: number;
}

export interface ResolvedCallerId {
  fromNumber: string;
  matchLabel: string;
  /** Numbers exist but all are at/over today's cap — the dial must be blocked. */
  allCapped: boolean;
}

const SAFE_ID = /^[A-Za-z0-9:_\-.]+$/;

/**
 * Count today's (UTC day) outbound calls per caller number for one owner.
 * One head-count query per number so results are exact (no row limits).
 * Errors fail open (count 0) so a transient DB issue never blocks dialing.
 */
export async function countOutboundCallsToday(
  supabase: SupabaseClient,
  userId: string,
  phones: string[],
  options: { now?: Date; excludeCallControlId?: string | null } = {},
): Promise<Record<string, number>> {
  const since = utcDayStartIso(options.now ?? new Date());
  const entries = await Promise.all(
    phones.map(async (phone) => {
      let q = supabase
        .from('calls')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('direction', 'outbound')
        .eq('from_number', phone)
        .gte('started_at', since);
      if (options.excludeCallControlId && SAFE_ID.test(options.excludeCallControlId)) {
        // Don't count the call being registered (webhook may have inserted it first).
        q = q.or(`telnyx_call_id.is.null,telnyx_call_id.neq.${options.excludeCallControlId}`);
      }
      const { count, error } = await q;
      if (error) {
        console.error('[caller-id] daily count failed:', phone, error.message);
        return [phone, 0] as const;
      }
      return [phone, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries);
}

export async function prefetchUserCallerNumbers(
  supabase: SupabaseClient,
  userId: string,
  options: {
    excludeCallControlId?: string | null;
    /** Skip the voice daily cap (e.g. SMS sender selection). */
    ignoreCap?: boolean;
  } = {},
): Promise<CallerNumberCache> {
  const { data: numbers } = await supabase
    .from('purchased_numbers')
    .select('phone_number, is_default, status, next_billing_date, stripe_subscription_id')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('is_default', { ascending: false })
    .order('purchased_at', { ascending: false });

  const callable = (numbers ?? []).filter((row) =>
    isNumberCallable(row as PurchasedNumberRow),
  ) as PurchasedNumberRow[];

  // On the free trial calls go out from the shared GrowthDialer number. Texts do not.
  let shared = false;
  if (!callable.length && !options.ignoreCap) {
    const trial = await trialCallerNumber(supabase, userId);
    if (trial) { callable.push({ phone_number: trial, is_default: true, status: 'active' }); shared = true; }
  }

  const callsToday = callable.length && !options.ignoreCap
    ? await countOutboundCallsToday(
      supabase,
      userId,
      callable.map((n) => n.phone_number),
      { excludeCallControlId: options.excludeCallControlId },
    )
    : {};

  return {
    numbers: callable,
    fallback: '',
    callsToday,
    cap: options.ignoreCap ? Number.POSITIVE_INFINITY : shared ? TRIAL_CALLS_A_DAY : DAILY_CALLER_ID_CAP,
  };
}

const TIER_LABELS = ['Local match', 'State match'] as const;

/**
 * Cap-aware local presence: best area-code/state match among numbers under
 * today's cap, fewest calls today among equals, default number as tiebreak.
 */
export function resolveCallerIdFromCache(
  cache: CallerNumberCache,
  leadPhone?: string | null,
): ResolvedCallerId {
  const pick = selectCallerNumber(cache.numbers, {
    tierOf: (n) => getPresenceTier(leadPhone, n.phone_number),
    callsTodayOf: (phone) => cache.callsToday?.[phone] ?? 0,
    cap: cache.cap ?? DAILY_CALLER_ID_CAP,
  });

  if (pick.allCapped) {
    return { fromNumber: '', matchLabel: 'Daily limit reached', allCapped: true };
  }
  if (pick.number) {
    const label = pick.tier === 0 || pick.tier === 1
      ? TIER_LABELS[pick.tier]
      : pick.number.is_default ? 'Default' : 'Rotation';
    return { fromNumber: pick.number.phone_number, matchLabel: label, allCapped: false };
  }
  return { fromNumber: cache.fallback, matchLabel: 'System', allCapped: false };
}

/** Record a dial in the cache so later picks in the same batch rotate. */
export function noteCallerIdUsed(cache: CallerNumberCache, phone: string): void {
  if (!phone) return;
  cache.callsToday[phone] = (cache.callsToday[phone] ?? 0) + 1;
}

/**
 * Resolve outbound caller ID for a lead — cap-aware local presence.
 */
export async function resolveCallerIdForLead(
  supabase: SupabaseClient,
  userId: string,
  leadPhone?: string | null,
  options: { excludeCallControlId?: string | null; ignoreCap?: boolean } = {},
): Promise<ResolvedCallerId> {
  const cache = await prefetchUserCallerNumbers(supabase, userId, options);
  return resolveCallerIdFromCache(cache, leadPhone);
}
