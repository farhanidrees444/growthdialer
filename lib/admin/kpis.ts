/**
 * KPI maths, daily series and account health scoring for the admin panel.
 *
 * Pure logic (no imports, no I/O) so it runs under
 * `node --experimental-strip-types --test`.
 */

const DAY_MS = 86_400_000;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** part ÷ whole as a 0–100 percentage with one decimal; null when whole is 0 or missing. */
export function pctOf(part: number | null | undefined, whole: number | null | undefined): number | null {
  if (part == null || whole == null || !Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return null;
  return round1((part / whole) * 100);
}

/** Average revenue per paying account (monthly), cents rounded; null with no paying accounts. */
export function arpa(mrr: number | null | undefined, paying: number | null | undefined): number | null {
  if (mrr == null || paying == null || paying <= 0) return null;
  return Math.round((mrr / paying) * 100) / 100;
}

export interface TrialCohortUser {
  createdAt: string;
  /** Paying now (or in a failed-payment state, i.e. converted and owes money). */
  paid: boolean;
}

/**
 * Trial-to-paid: of the accounts whose trial has fully ended — created
 * between `trialDays + windowDays` and `trialDays` days ago — the share that
 * pays now. Accounts still inside their trial are left out so they do not
 * drag the rate down.
 */
export function trialToPaid(
  users: readonly TrialCohortUser[],
  now: number,
  trialDays: number,
  windowDays = 30,
): { pct: number | null; paid: number; cohort: number } {
  const newest = now - trialDays * DAY_MS;
  const oldest = newest - windowDays * DAY_MS;
  let cohort = 0;
  let paid = 0;
  for (const u of users) {
    const t = Date.parse(u.createdAt);
    if (!Number.isFinite(t) || t < oldest || t >= newest) continue;
    cohort++;
    if (u.paid) paid++;
  }
  return { pct: pctOf(paid, cohort), paid, cohort };
}

export type ChurnStatus = 'goal' | 'ok' | 'over' | 'unknown';

/** At or under the goal, under the limit, or over the limit. */
export function churnStatus(churnPct: number | null | undefined, limitPct: number, goalPct: number): ChurnStatus {
  if (churnPct == null || !Number.isFinite(churnPct)) return 'unknown';
  if (churnPct <= goalPct) return 'goal';
  if (churnPct <= limitPct) return 'ok';
  return 'over';
}

/** Index 0 = oldest day. Days are UTC calendar days ending with today. */
export function dayStartUtc(ms: number): number {
  return ms - (((ms % DAY_MS) + DAY_MS) % DAY_MS);
}

/**
 * Count timestamps per UTC day for the last `days` days (today included).
 * Returns `days` numbers, oldest first. Out-of-range or bad timestamps are ignored.
 */
export function dailyCounts(timestamps: readonly (string | number | null | undefined)[], days: number, now: number): number[] {
  const out = new Array<number>(Math.max(0, days)).fill(0);
  if (days <= 0) return out;
  const today = dayStartUtc(now);
  const first = today - (days - 1) * DAY_MS;
  for (const raw of timestamps) {
    const t = typeof raw === 'number' ? raw : raw ? Date.parse(raw) : NaN;
    if (!Number.isFinite(t) || t < first || t >= today + DAY_MS) continue;
    out[Math.floor((t - first) / DAY_MS)]++;
  }
  return out;
}

/** Per-day ratio (0–100, one decimal) of two equal-length count series; null where the base is 0. */
export function ratioSeries(part: readonly number[], whole: readonly number[]): (number | null)[] {
  return whole.map((w, i) => pctOf(part[i] ?? 0, w));
}

/** Mean per day over the series, one decimal. */
export function perDay(series: readonly number[]): number {
  if (series.length === 0) return 0;
  return round1(series.reduce((a, b) => a + b, 0) / series.length);
}

/** ISO date labels (YYYY-MM-DD) matching dailyCounts' days, oldest first. */
export function dayLabels(days: number, now: number): string[] {
  const today = dayStartUtc(now);
  return Array.from({ length: Math.max(0, days) }, (_, i) =>
    new Date(today - (days - 1 - i) * DAY_MS).toISOString().slice(0, 10),
  );
}

// ─── Account health ────────────────────────────────────────────────────

export const AT_RISK_NO_CALL_DAYS = 7;
export const NEW_ACCOUNT_DAYS = 7;

export type HealthLevel = 'healthy' | 'at_risk' | 'churning' | 'new' | 'inactive';

export interface HealthInput {
  createdAt: string | null;
  lastCallAt: string | null;
  paying: boolean;
  trial: boolean;
  failedPayment: boolean;
  cancelling: boolean;
}

export interface HealthResult {
  level: HealthLevel;
  reasons: string[];
}

/**
 * Health of one account.
 *
 * - churning: payment failed or set to cancel at period end
 * - new: signed up within NEW_ACCOUNT_DAYS and has not called yet
 * - at_risk: paying or trialing with no call in AT_RISK_NO_CALL_DAYS days
 * - healthy: paying or trialing with a call in that window
 * - inactive: no plan and no recent call (free / lapsed)
 */
export function accountHealth(input: HealthInput, now: number): HealthResult {
  const reasons: string[] = [];
  const created = input.createdAt ? Date.parse(input.createdAt) : NaN;
  const lastCall = input.lastCallAt ? Date.parse(input.lastCallAt) : NaN;
  const daysSinceCall = Number.isFinite(lastCall) ? (now - lastCall) / DAY_MS : Infinity;
  const recentCall = daysSinceCall <= AT_RISK_NO_CALL_DAYS;

  if (input.failedPayment) reasons.push('payment failed');
  if (input.cancelling) reasons.push('cancelling at period end');
  if (reasons.length > 0) return { level: 'churning', reasons };

  const isNew = Number.isFinite(created) && now - created <= NEW_ACCOUNT_DAYS * DAY_MS;
  if (isNew && !Number.isFinite(lastCall)) return { level: 'new', reasons: ['signed up recently, no call yet'] };

  if (input.paying || input.trial) {
    if (recentCall) return { level: 'healthy', reasons: [] };
    return {
      level: 'at_risk',
      reasons: [
        Number.isFinite(lastCall)
          ? `no call in ${Math.floor(daysSinceCall)} days`
          : 'never placed a call',
      ],
    };
  }

  if (recentCall) return { level: 'healthy', reasons: ['calling without a plan'] };
  return { level: 'inactive', reasons: ['no plan'] };
}

export const HEALTH_LABEL: Record<HealthLevel, string> = {
  healthy: 'Healthy',
  at_risk: 'At risk',
  churning: 'Churning',
  new: 'New',
  inactive: 'Inactive',
};

export const HEALTH_TONE: Record<HealthLevel, 'success' | 'warn' | 'danger' | 'info' | 'neutral'> = {
  healthy: 'success',
  at_risk: 'warn',
  churning: 'danger',
  new: 'info',
  inactive: 'neutral',
};

// ─── Money helpers ────────────────────────────────────────────────────

/** Profit = revenue − expenses; null when revenue is unknown. Expenses default to 0 only when explicitly known. */
export function profit(revenue: number | null | undefined, expenses: number | null | undefined): number | null {
  if (revenue == null || expenses == null) return null;
  return Math.round((revenue - expenses) * 100) / 100;
}

/** First day of the UTC month as YYYY-MM-01. */
export function monthKeyUtc(now: number, offsetMonths = 0): string {
  const d = new Date(now);
  const m = d.getUTCMonth() + offsetMonths;
  const y = d.getUTCFullYear() + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${y}-${String(mm + 1).padStart(2, '0')}-01`;
}

/** Sum of expense rows for one month key (YYYY-MM-01). */
export function expensesForMonth(rows: readonly { month: string; amount_usd: number | string }[], month: string): number {
  let total = 0;
  for (const r of rows) {
    if (String(r.month).slice(0, 10) !== month) continue;
    const n = Number(r.amount_usd);
    if (Number.isFinite(n)) total += n;
  }
  return Math.round(total * 100) / 100;
}
