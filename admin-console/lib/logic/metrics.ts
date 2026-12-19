/**
 * Founder dashboard money maths and alert rules.
 *
 * Pure logic (no imports, no I/O) so it can be unit tested with
 * `node --experimental-strip-types --test`. Prices are passed in (the page
 * passes BILLING_CATALOG) so this file stays import-free.
 */

export interface PlanPrice {
  name: string;
  /** Per-seat monthly price on the monthly cycle. */
  monthly: number;
  /** Per-seat amount billed once a year on the annual cycle. */
  annualBilled: number;
}

export type PriceTable = Record<string, PlanPrice>;

/** Subset of public.subscriptions the dashboard reads. */
export interface SubscriptionRow {
  user_id: string;
  plan: string | null;
  billing_cycle: string | null;
  seats: number | null;
  status: string | null;
  current_period_start?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean | null;
  created_at?: string | null;
  updated_at?: string | null;
  billing_provider?: string | null;
  whop_sandbox?: boolean | null;
}

/** Alert thresholds. Change here; tests read the same constants. */
export const BALANCE_ALERT_USD = 10;
export const CHURN_TARGET_PCT = 5;
/** Stretch goal: the owner wants churn well under the 5% ceiling. */
export const CHURN_GOAL_PCT = 3;
export const FUNNEL_STEP_MIN_PCT = 20;
export const NUMBER_RELEASE_ALERT_DAYS = 3;
export const ALERT_SNOOZE_MS = 24 * 60 * 60 * 1000;

const DAY_MS = 86_400_000;

function ts(iso: string | null | undefined): number {
  if (!iso) return NaN;
  return Date.parse(iso);
}

/** Start of the current calendar month in UTC. */
export function monthStartUtc(now: number): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

/**
 * Monthly recurring revenue of one subscription, in whole currency units
 * (cents rounded). Annual plans are normalised to a month: billed ÷ 12.
 * Unknown plans (including 'trial') contribute 0.
 */
export function monthlyRevenue(row: SubscriptionRow, prices: PriceTable): number {
  const price = row.plan ? prices[row.plan] : undefined;
  if (!price) return 0;
  const seats = Math.max(1, Math.floor(Number(row.seats ?? 1)) || 1);
  const perSeat = row.billing_cycle === 'annual' ? price.annualBilled / 12 : price.monthly;
  return Math.round(perSeat * seats * 100) / 100;
}

/**
 * A paying subscription: status active, a real plan, and the paid period has
 * not run out. Trials are not paying.
 */
export function isPaying(row: SubscriptionRow, prices: PriceTable, now: number): boolean {
  if (row.status !== 'active') return false;
  if (!row.plan || !prices[row.plan]) return false;
  const end = ts(row.current_period_end);
  return !Number.isFinite(end) || end > now;
}

export function isTrial(row: SubscriptionRow, now: number): boolean {
  if (row.status === 'trialing') {
    const end = ts(row.current_period_end);
    return !Number.isFinite(end) || end > now;
  }
  return row.plan === 'trial' && row.status === 'active';
}

export const FAILED_PAYMENT_STATUSES = ['past_due', 'unpaid'] as const;

export function isFailedPayment(row: SubscriptionRow): boolean {
  return (FAILED_PAYMENT_STATUSES as readonly string[]).includes(row.status ?? '');
}

/**
 * Drop rows from the other billing environment, so sandbox test purchases do
 * not show up as live revenue (and the other way round).
 */
export function sameBillingEnvironment(row: SubscriptionRow, sandbox: boolean): boolean {
  if (row.billing_provider === 'whop' && typeof row.whop_sandbox === 'boolean') {
    return row.whop_sandbox === sandbox;
  }
  return true;
}

export interface MoneySummary {
  mrr: number;
  arr: number;
  paying: number;
  /** Paying accounts set to cancel at the end of their period. */
  cancelling: number;
  trials: number;
  newPaidThisMonth: number;
  cancelledThisMonth: number;
  /** Cancelled in the last 30 days ÷ paying 30 days ago, 0–100 (one decimal); null with no base. */
  churnPct: number | null;
  churnBase: number;
  cancelledLast30: number;
  failedPayments: SubscriptionRow[];
  seats: number;
}

/**
 * Money tiles.
 *
 * - newPaidThisMonth: paying rows created this calendar month (UTC).
 * - cancelledThisMonth / cancelledLast30: rows now 'canceled' whose last
 *   update falls in the period (the table has no canceled_at column; the
 *   status change is the last write on a cancelled row).
 * - churn base: accounts paying 30 days ago ≈ paying now that existed then
 *   + accounts cancelled in the window that existed then.
 */
export function computeMoney(
  rows: readonly SubscriptionRow[],
  prices: PriceTable,
  now: number,
): MoneySummary {
  const monthStart = monthStartUtc(now);
  const windowStart = now - 30 * DAY_MS;

  let mrr = 0;
  let paying = 0;
  let cancelling = 0;
  let trials = 0;
  let seats = 0;
  let newPaidThisMonth = 0;
  let cancelledThisMonth = 0;
  let cancelledLast30 = 0;
  let churnBase = 0;
  const failedPayments: SubscriptionRow[] = [];

  for (const row of rows) {
    const created = ts(row.created_at);
    const existedAtWindowStart = !Number.isFinite(created) || created < windowStart;

    if (isPaying(row, prices, now)) {
      paying++;
      seats += Math.max(1, Number(row.seats ?? 1) || 1);
      mrr += monthlyRevenue(row, prices);
      if (row.cancel_at_period_end) cancelling++;
      if (Number.isFinite(created) && created >= monthStart) newPaidThisMonth++;
      if (existedAtWindowStart) churnBase++;
    } else if (isTrial(row, now)) {
      trials++;
    }

    if (row.status === 'canceled') {
      const updated = ts(row.updated_at);
      if (Number.isFinite(updated) && updated >= monthStart) cancelledThisMonth++;
      if (Number.isFinite(updated) && updated >= windowStart) {
        cancelledLast30++;
        if (existedAtWindowStart && row.plan && prices[row.plan]) churnBase++;
      }
    }

    if (isFailedPayment(row)) failedPayments.push(row);
  }

  mrr = Math.round(mrr * 100) / 100;
  const churnPct = churnBase > 0 ? Math.round((cancelledLast30 / churnBase) * 1000) / 10 : null;

  return {
    mrr,
    arr: Math.round(mrr * 12 * 100) / 100,
    paying,
    cancelling,
    trials,
    newPaidThisMonth,
    cancelledThisMonth,
    churnPct,
    churnBase,
    cancelledLast30,
    failedPayments,
    seats,
  };
}

/**
 * Revenue expected this calendar month (UTC), monthly-normalised: MRR minus
 * paying accounts that are set to cancel with their paid period ending
 * before the month is out. Annual plans count at billed ÷ 12 like MRR.
 */
export function expectedMonthRevenue(
  rows: readonly SubscriptionRow[],
  prices: PriceTable,
  now: number,
): number {
  const d = new Date(now);
  const nextMonth = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  let total = 0;
  for (const row of rows) {
    if (!isPaying(row, prices, now)) continue;
    const end = ts(row.current_period_end);
    if (row.cancel_at_period_end && Number.isFinite(end) && end < nextMonth) continue;
    total += monthlyRevenue(row, prices);
  }
  return Math.round(total * 100) / 100;
}

/**
 * Estimated revenue of a past calendar month (UTC), monthly-normalised like
 * MRR. The table keeps only the latest state per account, so this counts
 * rows that existed before the month ended and were either still active, or
 * cancelled / failed after the month started (they paid at least part of it).
 * Trials and unknown plans count 0. An estimate, labelled as such in the UI.
 */
export function revenueForMonth(rows: readonly SubscriptionRow[], prices: PriceTable, monthStart: number, monthEnd: number): number {
  let total = 0;
  for (const row of rows) {
    if (!row.plan || !prices[row.plan]) continue;
    const created = ts(row.created_at);
    if (Number.isFinite(created) && created >= monthEnd) continue;
    const updated = ts(row.updated_at);
    const end = ts(row.current_period_end);
    let counted = false;
    if (row.status === 'active') counted = !Number.isFinite(end) || end > monthStart;
    else if (row.status === 'canceled' || isFailedPayment(row)) counted = Number.isFinite(updated) && updated >= monthStart;
    if (counted) total += monthlyRevenue(row, prices);
  }
  return Math.round(total * 100) / 100;
}

/** [start, end) of the previous calendar month in UTC. */
export function previousMonthUtc(now: number): { start: number; end: number } {
  const d = new Date(now);
  return { start: Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1), end: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) };
}

export function connectedRatePct(connected: number | null, total: number | null): number | null {
  if (connected == null || total == null || total <= 0) return null;
  return Math.round((connected / total) * 1000) / 10;
}

// ─── Alerts ─────────────────────────────────────────────────────────────

export type AlertSeverity = 'danger' | 'warn' | 'info';

export interface AdminAlert {
  /** Stable key: a closed alert stays closed until its key changes. */
  key: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  /** Admin path (a console path), optionally with an in-page anchor. */
  href?: string;
}

export interface AlertInputs {
  /** Voice account balance in USD; null when unavailable. */
  balanceUsd: number | null;
  failedPayments: number;
  churnPct: number | null;
  weakSteps: { key: string; label: string; pctOfPrevious: number }[];
  funnelWindowDays: number;
  numbersReleasingSoon: number;
  now: number;
}

function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

function monthKey(now: number): string {
  return new Date(now).toISOString().slice(0, 7);
}

export function deriveAlerts(input: AlertInputs): AdminAlert[] {
  const alerts: AdminAlert[] = [];

  if (input.balanceUsd != null && input.balanceUsd < BALANCE_ALERT_USD) {
    alerts.push({
      key: `balance-low:${dayKey(input.now)}`,
      severity: 'danger',
      title: `Voice balance is $${input.balanceUsd.toFixed(2)}`,
      detail: `Below $${BALANCE_ALERT_USD}. Top up the voice account before calls and number orders start failing.`,
      href: '/overview#ops',
    });
  }

  if (input.failedPayments > 0) {
    alerts.push({
      key: `failed-payments:${input.failedPayments}`,
      severity: 'danger',
      title: `${input.failedPayments} failed payment${input.failedPayments === 1 ? '' : 's'}`,
      detail: 'Subscriptions in past due or unpaid. Reach out before access lapses.',
      href: '/overview#money',
    });
  }

  if (input.churnPct != null && input.churnPct > CHURN_TARGET_PCT) {
    alerts.push({
      key: `churn-high:${monthKey(input.now)}`,
      severity: 'warn',
      title: `Churn is ${input.churnPct}% over 30 days`,
      detail: `Above the ${CHURN_TARGET_PCT}% limit (goal ${CHURN_GOAL_PCT}%).`,
      href: '/kpis',
    });
  }

  for (const step of input.weakSteps) {
    alerts.push({
      key: `funnel-step:${step.key}:${input.funnelWindowDays}d`,
      severity: 'warn',
      title: `Only ${step.pctOfPrevious}% reach “${step.label}”`,
      detail: `Step conversion is under ${FUNNEL_STEP_MIN_PCT}% for signups in the last ${input.funnelWindowDays} days.`,
      href: '/marketing#funnel',
    });
  }

  if (input.numbersReleasingSoon > 0) {
    alerts.push({
      key: `numbers-releasing:${input.numbersReleasingSoon}:${dayKey(input.now)}`,
      severity: 'info',
      title: `${input.numbersReleasingSoon} number${input.numbersReleasingSoon === 1 ? '' : 's'} release within ${NUMBER_RELEASE_ALERT_DAYS} days`,
      detail: 'Owners have no active plan; the nightly job releases them once their date passes.',
      href: '/overview#usage',
    });
  }

  return alerts;
}

export interface AlertState {
  /** Epoch ms until which the alert is hidden. */
  snoozedUntil?: number;
  closed?: boolean;
}

export type AlertStateMap = Record<string, AlertState>;

export function isAlertVisible(alert: AdminAlert, state: AlertStateMap, now: number): boolean {
  const s = state[alert.key];
  if (!s) return true;
  if (s.closed) return false;
  if (typeof s.snoozedUntil === 'number' && s.snoozedUntil > now) return false;
  return true;
}

export function visibleAlerts(alerts: readonly AdminAlert[], state: AlertStateMap, now: number): AdminAlert[] {
  return alerts.filter((a) => isAlertVisible(a, state, now));
}

/** Drop state for keys no longer present and expired snoozes, so storage never grows. */
export function pruneAlertState(alerts: readonly AdminAlert[], state: AlertStateMap, now: number): AlertStateMap {
  const keys = new Set(alerts.map((a) => a.key));
  const next: AlertStateMap = {};
  for (const [key, value] of Object.entries(state)) {
    if (!keys.has(key)) continue;
    if (value.closed) next[key] = { closed: true };
    else if (typeof value.snoozedUntil === 'number' && value.snoozedUntil > now) {
      next[key] = { snoozedUntil: value.snoozedUntil };
    }
  }
  return next;
}

export function snoozeAlert(state: AlertStateMap, key: string, now: number): AlertStateMap {
  return { ...state, [key]: { snoozedUntil: now + ALERT_SNOOZE_MS } };
}

export function closeAlert(state: AlertStateMap, key: string): AlertStateMap {
  return { ...state, [key]: { closed: true } };
}

/** "example.com" from an email; "unknown" when missing. */
export function emailDomain(email: string | null | undefined): string {
  const at = email?.lastIndexOf('@') ?? -1;
  if (!email || at < 0 || at === email.length - 1) return 'unknown';
  return email.slice(at + 1).toLowerCase();
}

/** First-touch source from signup metadata, or "unknown". */
export function signupSource(meta: Record<string, unknown> | null | undefined): string {
  if (!meta) return 'unknown';
  const keys = ['first_utm_source', 'utm_source', 'signup_source', 'source'];
  for (const key of keys) {
    const v = meta[key];
    if (typeof v === 'string' && v.trim()) {
      const medium = meta[key.replace('source', 'medium')];
      const base = v.trim().slice(0, 60);
      return typeof medium === 'string' && medium.trim() ? `${base} / ${medium.trim().slice(0, 40)}` : base;
    }
  }
  return 'unknown';
}
