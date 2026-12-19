import { test } from "node:test";
import assert from "node:assert/strict";
import { BILLING_CATALOG } from "../lib/logic/billing.ts";
import {
  ALERT_SNOOZE_MS,
  BALANCE_ALERT_USD,
  CHURN_TARGET_PCT,
  closeAlert,
  computeMoney,
  connectedRatePct,
  deriveAlerts,
  emailDomain,
  monthlyRevenue,
  pruneAlertState,
  sameBillingEnvironment,
  signupSource,
  snoozeAlert,
  visibleAlerts,
} from "../lib/logic/metrics.ts";

const NOW = Date.parse("2026-12-19T12:00:00Z");
const DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString();
const sub = (over = {}) => ({
  user_id: over.user_id ?? Math.random().toString(36).slice(2),
  plan: "starter",
  billing_cycle: "monthly",
  seats: 1,
  status: "active",
  current_period_end: iso(NOW + 10 * DAY),
  cancel_at_period_end: false,
  created_at: iso(NOW - 90 * DAY),
  updated_at: iso(NOW - 40 * DAY),
  ...over,
});

test("monthly revenue: monthly × seats, annual billed ÷ 12 × seats, unknown plan 0", () => {
  assert.equal(monthlyRevenue(sub({ seats: 3 }), BILLING_CATALOG), 147);
  assert.equal(monthlyRevenue(sub({ plan: "growth", billing_cycle: "annual", seats: 2 }), BILLING_CATALOG), 126);
  assert.equal(monthlyRevenue(sub({ plan: "pro", billing_cycle: "annual" }), BILLING_CATALOG), 95);
  assert.equal(monthlyRevenue(sub({ plan: "trial" }), BILLING_CATALOG), 0);
  assert.equal(monthlyRevenue(sub({ seats: null }), BILLING_CATALOG), 49);
});

test("MRR/ARR count only paying rows (active, real plan, period not over)", () => {
  const rows = [
    sub({ seats: 2 }), // 98
    sub({ plan: "growth", billing_cycle: "annual" }), // 63
    sub({ status: "trialing" }), // trial
    sub({ status: "past_due" }), // failed
    sub({ status: "active", current_period_end: iso(NOW - DAY) }), // lapsed
    sub({ status: "canceled", updated_at: iso(NOW - 2 * DAY) }),
  ];
  const m = computeMoney(rows, BILLING_CATALOG, NOW);
  assert.equal(m.mrr, 161);
  assert.equal(m.arr, 1932);
  assert.equal(m.paying, 2);
  assert.equal(m.seats, 3);
  assert.equal(m.trials, 1);
  assert.equal(m.failedPayments.length, 1);
  assert.equal(m.cancelledThisMonth, 1);
});

test("new paid this month and cancelling counts", () => {
  const rows = [
    sub({ created_at: iso(Date.parse("2026-12-02T00:00:00Z")) }),
    sub({ created_at: iso(Date.parse("2026-11-30T23:00:00Z")), cancel_at_period_end: true }),
  ];
  const m = computeMoney(rows, BILLING_CATALOG, NOW);
  assert.equal(m.newPaidThisMonth, 1);
  assert.equal(m.cancelling, 1);
});

test("churn = cancelled in last 30d ÷ paying 30 days ago", () => {
  const rows = [
    ...Array.from({ length: 8 }, () => sub()), // paying, existed 30d ago
    sub({ created_at: iso(NOW - 5 * DAY) }), // new: not in base
    sub({ status: "canceled", updated_at: iso(NOW - 3 * DAY) }), // churned, in base
    sub({ status: "canceled", updated_at: iso(NOW - 60 * DAY) }), // old cancel: ignored
  ];
  const m = computeMoney(rows, BILLING_CATALOG, NOW);
  assert.equal(m.churnBase, 9);
  assert.equal(m.cancelledLast30, 1);
  assert.equal(m.churnPct, 11.1);
  assert.equal(computeMoney([], BILLING_CATALOG, NOW).churnPct, null);
});

test("sandbox rows are kept apart from live rows", () => {
  assert.equal(sameBillingEnvironment({ billing_provider: "whop", whop_sandbox: true }, false), false);
  assert.equal(sameBillingEnvironment({ billing_provider: "whop", whop_sandbox: false }, false), true);
  assert.equal(sameBillingEnvironment({ billing_provider: null, whop_sandbox: null }, false), true);
});

test("connected rate", () => {
  assert.equal(connectedRatePct(3, 12), 25);
  assert.equal(connectedRatePct(0, 0), null);
  assert.equal(connectedRatePct(null, 5), null);
});

test("alerts fire on each threshold and stay quiet otherwise", () => {
  const quiet = deriveAlerts({
    balanceUsd: BALANCE_ALERT_USD + 1,
    failedPayments: 0,
    churnPct: CHURN_TARGET_PCT,
    weakSteps: [],
    funnelWindowDays: 30,
    numbersReleasingSoon: 0,
    now: NOW,
  });
  assert.equal(quiet.length, 0);
  assert.equal(
    deriveAlerts({
      balanceUsd: null,
      failedPayments: 0,
      churnPct: null,
      weakSteps: [],
      funnelWindowDays: 30,
      numbersReleasingSoon: 0,
      now: NOW,
    }).length,
    0,
    "unavailable balance is not an alert",
  );

  const loud = deriveAlerts({
    balanceUsd: 4.5,
    failedPayments: 2,
    churnPct: CHURN_TARGET_PCT + 0.1,
    weakSteps: [{ key: "has_leads", label: "Has leads", pctOfPrevious: 12.5 }],
    funnelWindowDays: 7,
    numbersReleasingSoon: 3,
    now: NOW,
  });
  assert.deepEqual(
    loud.map((a) => a.key.split(":")[0]),
    ["balance-low", "failed-payments", "churn-high", "funnel-step", "numbers-releasing"],
  );
  assert.ok(loud.some((a) => a.key === "funnel-step:has_leads:7d"));
  assert.equal(new Set(loud.map((a) => a.key)).size, loud.length, "keys are unique");
});

test("snooze hides for 24h, close hides until the key changes, prune drops stale state", () => {
  const alerts = [
    { key: "a", severity: "warn", title: "A", detail: "" },
    { key: "b", severity: "info", title: "B", detail: "" },
  ];
  let state = snoozeAlert({}, "a", NOW);
  assert.deepEqual(visibleAlerts(alerts, state, NOW).map((a) => a.key), ["b"]);
  assert.deepEqual(visibleAlerts(alerts, state, NOW + ALERT_SNOOZE_MS + 1).map((a) => a.key), ["a", "b"]);

  state = closeAlert(state, "b");
  assert.deepEqual(visibleAlerts(alerts, state, NOW + 10 * ALERT_SNOOZE_MS).map((a) => a.key), ["a"]);

  const pruned = pruneAlertState([alerts[1]], { ...state, gone: { closed: true } }, NOW);
  assert.deepEqual(pruned, { b: { closed: true } });
  assert.deepEqual(pruneAlertState(alerts, snoozeAlert({}, "a", NOW), NOW + ALERT_SNOOZE_MS + 1), {});
});

test("email domain and signup source", () => {
  assert.equal(emailDomain("Pat@Example.COM"), "example.com");
  assert.equal(emailDomain(null), "unknown");
  assert.equal(emailDomain("nope@"), "unknown");
  assert.equal(signupSource(undefined), "unknown");
  assert.equal(signupSource({ full_name: "x" }), "unknown");
  assert.equal(signupSource({ first_utm_source: "google", first_utm_medium: "cpc" }), "google / cpc");
  assert.equal(signupSource({ utm_source: "newsletter" }), "newsletter");
});

test("revenue for last month (estimate) and the previous-month window", async () => {
  const { revenueForMonth, previousMonthUtc } = await import("../lib/logic/metrics.ts");
  const prices = { pro: { name: "Pro", monthly: 50, annualBilled: 480 } };
  const now = Date.parse("2026-12-19T12:00:00Z");
  const { start, end } = previousMonthUtc(now);
  assert.equal(new Date(start).toISOString(), "2026-11-01T00:00:00.000Z");
  assert.equal(new Date(end).toISOString(), "2026-12-01T00:00:00.000Z");
  const rows = [
    { user_id: "a", plan: "pro", billing_cycle: "monthly", seats: 2, status: "active", created_at: "2026-10-01T00:00:00Z" }, // 100
    { user_id: "b", plan: "pro", billing_cycle: "annual", seats: 1, status: "active", created_at: "2026-11-10T00:00:00Z" }, // 40
    { user_id: "c", plan: "pro", billing_cycle: "monthly", seats: 1, status: "active", created_at: "2026-12-05T00:00:00Z" }, // after: 0
    { user_id: "d", plan: "pro", billing_cycle: "monthly", seats: 1, status: "canceled", created_at: "2026-09-01T00:00:00Z", updated_at: "2026-11-20T00:00:00Z" }, // 50
    { user_id: "e", plan: "pro", billing_cycle: "monthly", seats: 1, status: "canceled", created_at: "2026-09-01T00:00:00Z", updated_at: "2026-10-20T00:00:00Z" }, // left before: 0
    { user_id: "f", plan: "trial", billing_cycle: null, seats: 1, status: "trialing", created_at: "2026-11-01T00:00:00Z" }, // 0
    { user_id: "g", plan: "pro", billing_cycle: "monthly", seats: 1, status: "active", created_at: "2026-01-01T00:00:00Z", current_period_end: "2026-10-15T00:00:00Z" }, // lapsed: 0
  ];
  assert.equal(revenueForMonth(rows, prices, start, end), 190);
  assert.equal(revenueForMonth([], prices, start, end), 0);
});
