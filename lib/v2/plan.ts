/** What each plan opens. The Billing page, the app and the server all read this one table. No network here. */

export type PlanKey = 'starter' | 'growth' | 'pro';
export const PLAN_ORDER: PlanKey[] = ['starter', 'growth', 'pro'];
export const PLAN_NAME: Record<PlanKey, string> = { starter: 'Starter', growth: 'Growth', pro: 'Pro' };

export interface Limits {
  /** People called at once. 1 is the power dialer; more is the parallel dialer. */
  lines: number;
  /** Phone numbers the plan lets the account hold. */
  numbers: number;
  /** Transcript and summary of recorded calls. */
  transcripts: boolean;
  receptionist: boolean;
  /** Minutes of the receptionist included each month. */
  receptionistMinutes: number;
  /** Minutes of calls to the US and Canada included each month, per person. After that, calls are paid from the balance. */
  callMinutes: number;
  /** Recording, noise cancellation, the voicemail message and call forwarding. In every plan, not on the free trial. */
  callTools: boolean;
}

export const LIMITS: Record<PlanKey, Limits> = {
  starter: { lines: 1, numbers: 1, transcripts: false, receptionist: false, receptionistMinutes: 0, callMinutes: 2000, callTools: true },
  growth: { lines: 1, numbers: 3, transcripts: true, receptionist: true, receptionistMinutes: 60, callMinutes: 3000, callTools: true },
  pro: { lines: 5, numbers: 5, transcripts: true, receptionist: true, receptionistMinutes: 200, callMinutes: 5000, callTools: true },
};

/** For accounts from before billing, and until the plan is known. The free trial itself has its own, smaller table: TRIAL_LIMITS in plan-server. */
export const OPEN: Limits = LIMITS.pro;

export const isPlan = (value: unknown): value is PlanKey => typeof value === 'string' && value in LIMITS;
export const limitsOf = (plan: unknown): Limits => (isPlan(plan) ? LIMITS[plan] : OPEN);

export type Gate = 'parallel' | 'transcripts' | 'receptionist';
const has = (l: Limits, gate: Gate) => (gate === 'parallel' ? l.lines > 1 : gate === 'transcripts' ? l.transcripts : l.receptionist);
export const allows = (limits: Limits, gate: Gate): boolean => has(limits, gate);
/** The smallest plan that opens a feature, for "this is part of Growth". */
export const planWith = (gate: Gate): PlanKey => PLAN_ORDER.find((p) => has(LIMITS[p], gate)) ?? 'pro';
/** "Growth and Pro", "Pro": the plans a feature is in, as words. */
export function plansWith(gate: Gate): string {
  const names = PLAN_ORDER.filter((p) => has(LIMITS[p], gate)).map((p) => PLAN_NAME[p]);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? 'Pro';
}

/** What the Billing page lists under each plan. Only things that work today. */
export const FEATURES: Record<PlanKey, string[]> = {
  starter: [
    'Power dialer: one call after another, by itself',
    '1 phone number',
    'Inbox, voicemail and texts',
    'Call recording',
  ],
  growth: [
    'Everything in Starter',
    '3 phone numbers',
    'Transcript and summary of recorded calls',
    'AI Receptionist, 60 minutes a month',
  ],
  pro: [
    'Everything in Growth',
    'Parallel dialer: up to 5 people at once',
    '5 phone numbers',
    'AI Receptionist, 200 minutes a month',
  ],
};
