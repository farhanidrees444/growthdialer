/**
 * The Overview "Users" strip: who is free, trialing, paying, churned, new and
 * active, plus the matching Customers filter.
 *
 * Pure logic (no imports, no I/O) so it runs under
 * `node --experimental-strip-types --test`.
 */

const DAY_MS = 86_400_000;

/** What the strip needs to know about one account (built from the accounts loader). */
export interface UserFacts {
  createdAt: string;
  /** Last call of any direction (the accounts loader looks back 90 days). */
  lastCallAt: string | null;
  /** Active paid subscription (status active, real plan, period not over). */
  paying: boolean;
  /** Trialing now (and not paying). */
  trial: boolean;
  /** Past due or unpaid. */
  failed: boolean;
  /** Seats on the subscription row; null without one. */
  seats: number | null;
  /** Subscription status (null without a row). */
  status: string | null;
  /** Subscription row's last update; for a cancelled row, when it was cancelled. */
  statusUpdatedAt: string | null;
}

export const USER_SEGMENTS = [
  'free',
  'trialing',
  'paying',
  'past_due',
  'churned_30d',
  'new_today',
  'new_7d',
  'new_30d',
  'active_7d',
] as const;

export type UserSegment = (typeof USER_SEGMENTS)[number];

export const USER_SEGMENT_LABEL: Record<UserSegment, string> = {
  free: 'Free',
  trialing: 'Trialing',
  paying: 'Paying',
  past_due: 'Past due',
  churned_30d: 'Churned last 30 days',
  new_today: 'New today',
  new_7d: 'New last 7 days',
  new_30d: 'New last 30 days',
  active_7d: 'Active last 7 days',
};

export function isUserSegment(v: unknown): v is UserSegment {
  return typeof v === 'string' && (USER_SEGMENTS as readonly string[]).includes(v);
}

function ms(iso: string | null | undefined): number {
  return iso ? Date.parse(iso) : NaN;
}

/** Start of the UTC calendar day containing `now`. */
function utcDayStart(now: number): number {
  return now - (((now % DAY_MS) + DAY_MS) % DAY_MS);
}

/**
 * Segment membership. Free / trialing / paying / past due partition every
 * account (each account is in exactly one); the rest overlap.
 *
 * - free: no active paid subscription, not trialing, not past due
 *   (no row at all, or a cancelled / expired one).
 * - churned_30d: subscription status 'canceled' and the row was last updated
 *   in the last 30 days (same rule as the churn figure).
 * - new_today: signed up since 00:00 UTC; new_7d / new_30d: in the last 7 / 30 × 24 h.
 * - active_7d: a call in the last 7 days.
 */
export function inUserSegment(u: UserFacts, segment: UserSegment, now: number): boolean {
  const created = ms(u.createdAt);
  switch (segment) {
    case 'paying':
      return u.paying;
    case 'trialing':
      return !u.paying && u.trial;
    case 'past_due':
      return !u.paying && !u.trial && u.failed;
    case 'free':
      return !u.paying && !u.trial && !u.failed;
    case 'churned_30d': {
      const t = ms(u.statusUpdatedAt);
      return u.status === 'canceled' && Number.isFinite(t) && t >= now - 30 * DAY_MS && t <= now;
    }
    case 'new_today':
      return Number.isFinite(created) && created >= utcDayStart(now) && created <= now;
    case 'new_7d':
      return Number.isFinite(created) && created >= now - 7 * DAY_MS && created <= now;
    case 'new_30d':
      return Number.isFinite(created) && created >= now - 30 * DAY_MS && created <= now;
    case 'active_7d': {
      const t = ms(u.lastCallAt);
      return Number.isFinite(t) && t >= now - 7 * DAY_MS && t <= now;
    }
  }
}

export interface UserStripCounts {
  total: number;
  free: number;
  trialing: number;
  paying: number;
  pastDue: number;
  /** Sum of seats over paying accounts (at least 1 each). */
  payingSeats: number;
  churned30d: number;
  newToday: number;
  new7d: number;
  new30d: number;
  active7d: number;
}

export function userStripCounts(users: readonly UserFacts[], now: number): UserStripCounts {
  const c: UserStripCounts = {
    total: users.length,
    free: 0,
    trialing: 0,
    paying: 0,
    pastDue: 0,
    payingSeats: 0,
    churned30d: 0,
    newToday: 0,
    new7d: 0,
    new30d: 0,
    active7d: 0,
  };
  for (const u of users) {
    if (inUserSegment(u, 'paying', now)) {
      c.paying++;
      c.payingSeats += Math.max(1, Math.floor(Number(u.seats ?? 1)) || 1);
    } else if (inUserSegment(u, 'trialing', now)) c.trialing++;
    else if (inUserSegment(u, 'past_due', now)) c.pastDue++;
    else c.free++;
    if (inUserSegment(u, 'churned_30d', now)) c.churned30d++;
    if (inUserSegment(u, 'new_today', now)) c.newToday++;
    if (inUserSegment(u, 'new_7d', now)) c.new7d++;
    if (inUserSegment(u, 'new_30d', now)) c.new30d++;
    if (inUserSegment(u, 'active_7d', now)) c.active7d++;
  }
  return c;
}

/** Customers page link for a segment (all accounts, not only those with a plan). */
export function customersHref(segment?: UserSegment): string {
  return segment ? `/customers?scope=all&segment=${segment}` : '/customers?scope=all';
}
