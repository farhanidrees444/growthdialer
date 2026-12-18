/**
 * Caller-ID reputation protection: per-number daily outbound cap + rotation.
 *
 * Pure logic (no imports, no I/O) so it can be unit tested with
 * `node --experimental-strip-types --test`. The I/O side (counting today's
 * calls, presence matching) lives in `lib/dialer/resolve-caller-id.ts`.
 *
 * "Today" is the UTC calendar day (00:00 UTC → 24:00 UTC). We don't store an
 * owner timezone, and a fixed boundary keeps the cap identical across every
 * dial path and server region.
 */

/** Max outbound calls per caller ID per UTC day. */
export const DAILY_CALLER_ID_CAP = 100;

/** Shown when every caller ID is at/over today's cap (vendor-neutral). */
export const CALLER_ID_CAP_MESSAGE =
  "All your caller IDs reached today's safe calling limit. Add a number or try tomorrow.";

/** Machine-readable reason / error code for the all-capped block. */
export const CALLER_ID_CAP_REASON = 'caller_id_cap';

/**
 * Presence tier: lower is better.
 * 0 = exact area-code match, 1 = same-state match, 2 = no local match.
 */
export type PresenceTier = 0 | 1 | 2;

export interface CapCandidate {
  phone_number: string;
  is_default: boolean;
}

export interface CallerIdSelection<T extends CapCandidate> {
  /** Chosen number, or null when there are no numbers or all are capped. */
  number: T | null;
  tier: PresenceTier | null;
  callsToday: number;
  /** True only when numbers exist but every one is at/over the cap. */
  allCapped: boolean;
}

/** ISO timestamp of the start of the UTC day containing `now`. */
export function utcDayStartIso(now: Date = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

export function isUnderCap(callsToday: number, cap: number = DAILY_CALLER_ID_CAP): boolean {
  return callsToday < cap;
}

/**
 * Pick the caller ID for one outbound call.
 *
 * 1. Numbers at/over `cap` are skipped.
 * 2. Best presence tier wins (local area code → same state → any).
 * 3. Within a tier, the number with the fewest calls today wins (rotation).
 * 4. Remaining ties: default number first, then original list order.
 */
export function selectCallerNumber<T extends CapCandidate>(
  numbers: readonly T[],
  opts: {
    tierOf: (n: T) => PresenceTier;
    callsTodayOf: (phone: string) => number;
    cap?: number;
  },
): CallerIdSelection<T> {
  const cap = opts.cap ?? DAILY_CALLER_ID_CAP;
  if (numbers.length === 0) {
    return { number: null, tier: null, callsToday: 0, allCapped: false };
  }

  let best: { n: T; tier: PresenceTier; count: number } | null = null;
  for (const n of numbers) {
    const count = Math.max(0, opts.callsTodayOf(n.phone_number) || 0);
    if (!isUnderCap(count, cap)) continue;
    const tier = opts.tierOf(n);
    if (
      !best
      || tier < best.tier
      || (tier === best.tier && count < best.count)
      || (tier === best.tier && count === best.count && n.is_default && !best.n.is_default)
    ) {
      best = { n, tier, count };
    }
  }

  if (!best) {
    return { number: null, tier: null, callsToday: 0, allCapped: true };
  }
  const chosen = best as { n: T; tier: PresenceTier; count: number };
  return { number: chosen.n, tier: chosen.tier, callsToday: chosen.count, allCapped: false };
}

/** Remaining safe calls today across all numbers (for batch sizing / UI). */
export function remainingCapacity(
  phones: readonly string[],
  callsTodayOf: (phone: string) => number,
  cap: number = DAILY_CALLER_ID_CAP,
): number {
  return phones.reduce((sum, p) => sum + Math.max(0, cap - (callsTodayOf(p) || 0)), 0);
}
