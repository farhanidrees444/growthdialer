/**
 * Activation funnel for the founder dashboard.
 *
 * Pure logic (no imports, no I/O) so it can be unit tested with
 * `node --experimental-strip-types --test`. The loader in lib/data/load.ts
 * fills in one FunnelUser per signup; everything here is arithmetic.
 *
 * The funnel is strict: a user counts at a step only if they also reached
 * every step before it. That keeps the counts monotonic, so the drop between
 * two steps is always a real loss of people.
 */

export const FUNNEL_STEPS = [
  { key: 'signed_up', label: 'Signed up' },
  { key: 'has_number', label: 'Has a line to call from' },
  { key: 'has_leads', label: 'Has leads (not sample)' },
  { key: 'first_call', label: 'Placed first call' },
  { key: 'first_connected', label: 'First connected call' },
  { key: 'paid', label: 'Paid' },
] as const;

export type FunnelStepKey = (typeof FUNNEL_STEPS)[number]['key'];

/**
 * When the free trial opened (mirrors TRIAL_OPENED in lib/v2/trial.ts). From
 * then on every account without a plan calls from the one shared trial number,
 * so it has a line from the moment it signs up without buying a number.
 */
export const TRIAL_OPENED = '2026-12-24T20:00:00.000Z';

/**
 * Whether the account had a line to call from: a number of its own, the shared
 * trial number (any account made since the trial opened), or proof it called
 * out. Owning a number alone would stop every trial account at step two.
 */
export function hasCallingLine(a: { ownsNumber: boolean; createdAt: string | null | undefined; placedCall?: boolean }): boolean {
  if (a.ownsNumber || a.placedCall) return true;
  const created = a.createdAt ? Date.parse(a.createdAt) : NaN;
  return Number.isFinite(created) && created >= Date.parse(TRIAL_OPENED);
}

export interface FunnelUser {
  id: string;
  /** Has a line to call from (own number or the shared trial number); see hasCallingLine. */
  hasNumber: boolean;
  hasLeads: boolean;
  placedCall: boolean;
  connectedCall: boolean;
  paid: boolean;
}

export interface FunnelStepResult {
  key: FunnelStepKey;
  label: string;
  count: number;
  /** Share of all signups in the window, 0–100 (one decimal). */
  pctOfSignups: number;
  /** Conversion from the previous step, 0–100 (one decimal). 100 for the first step. */
  pctOfPrevious: number;
  /** People lost since the previous step. 0 for the first step. */
  dropFromPrevious: number;
}

export interface FunnelResult {
  steps: FunnelStepResult[];
  /** The step with the worst conversion from the step before it, or null when there is no data. */
  biggestDropKey: FunnelStepKey | null;
  signups: number;
}

export const FUNNEL_WINDOWS = [7, 30, 90] as const;
export type FunnelWindow = (typeof FUNNEL_WINDOWS)[number];
export const DEFAULT_FUNNEL_WINDOW: FunnelWindow = 30;

/** Parse the ?window= search param; anything unexpected falls back to 30 days. */
export function parseFunnelWindow(value: unknown): FunnelWindow {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number(raw);
  return (FUNNEL_WINDOWS as readonly number[]).includes(n) ? (n as FunnelWindow) : DEFAULT_FUNNEL_WINDOW;
}

/** Whether the user meets the condition of one step on its own (not strict). */
function meets(user: FunnelUser, key: FunnelStepKey): boolean {
  switch (key) {
    case 'signed_up':
      return true;
    case 'has_number':
      return user.hasNumber;
    case 'has_leads':
      return user.hasLeads;
    case 'first_call':
      return user.placedCall;
    case 'first_connected':
      return user.connectedCall;
    case 'paid':
      return user.paid;
  }
}

/** Index of the furthest step reached in order (0 = signed up). */
export function activationIndex(user: FunnelUser): number {
  let reached = 0;
  for (let i = 1; i < FUNNEL_STEPS.length; i++) {
    if (!meets(user, FUNNEL_STEPS[i].key)) break;
    reached = i;
  }
  return reached;
}

/** The furthest funnel step this user reached, in order. */
export function activationStep(user: FunnelUser): FunnelStepKey {
  return FUNNEL_STEPS[activationIndex(user)].key;
}

export function funnelStepLabel(key: FunnelStepKey): string {
  return FUNNEL_STEPS.find((s) => s.key === key)?.label ?? key;
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

export function computeFunnel(users: readonly FunnelUser[]): FunnelResult {
  const counts = new Array<number>(FUNNEL_STEPS.length).fill(0);
  for (const user of users) {
    const reached = activationIndex(user);
    for (let i = 0; i <= reached; i++) counts[i]++;
  }

  const signups = counts[0];
  const steps: FunnelStepResult[] = FUNNEL_STEPS.map((step, i) => {
    const prev = i === 0 ? counts[0] : counts[i - 1];
    return {
      key: step.key,
      label: step.label,
      count: counts[i],
      pctOfSignups: pct(counts[i], signups),
      pctOfPrevious: i === 0 ? (signups > 0 ? 100 : 0) : pct(counts[i], prev),
      dropFromPrevious: i === 0 ? 0 : prev - counts[i],
    };
  });

  // Worst step-to-step conversion; ties go to the larger absolute loss, then the earlier step.
  let biggestDropKey: FunnelStepKey | null = null;
  let worstRate = Infinity;
  let worstDrop = -1;
  for (let i = 1; i < steps.length; i++) {
    const prev = steps[i - 1].count;
    if (prev <= 0) continue;
    const rate = steps[i].count / prev;
    const drop = steps[i].dropFromPrevious;
    if (drop <= 0) continue;
    if (rate < worstRate || (rate === worstRate && drop > worstDrop)) {
      worstRate = rate;
      worstDrop = drop;
      biggestDropKey = steps[i].key;
    }
  }

  return { steps, biggestDropKey, signups };
}

/**
 * Steps whose conversion from the step before is below `minPct`, ignoring
 * steps where the previous step has fewer than `minSample` people (noise).
 */
export function weakFunnelSteps(
  result: FunnelResult,
  minPct: number,
  minSample = 5,
): FunnelStepResult[] {
  const weak: FunnelStepResult[] = [];
  for (let i = 1; i < result.steps.length; i++) {
    const prev = result.steps[i - 1].count;
    if (prev < minSample) continue;
    if (result.steps[i].pctOfPrevious < minPct) weak.push(result.steps[i]);
  }
  return weak;
}
