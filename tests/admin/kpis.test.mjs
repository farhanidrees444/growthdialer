import { test } from "node:test";
import assert from "node:assert/strict";
import { BILLING_CATALOG } from "../../lib/billing/catalog.ts";
import { expectedMonthRevenue } from "../../lib/admin/metrics.ts";
import {
  accountHealth,
  arpa,
  churnStatus,
  dailyCounts,
  dayLabels,
  expensesForMonth,
  monthKeyUtc,
  pctOf,
  perDay,
  profit,
  ratioSeries,
  trialToPaid,
} from "../../lib/admin/kpis.ts";

const NOW = Date.parse("2026-12-19T12:00:00Z");
const D = 86_400_000;
const iso = (ms) => new Date(ms).toISOString();

test("pctOf and ARPA", () => {
  assert.equal(pctOf(1, 3), 33.3);
  assert.equal(pctOf(0, 0), null);
  assert.equal(pctOf(null, 4), null);
  assert.equal(arpa(1000, 8), 125);
  assert.equal(arpa(100, 3), 33.33);
  assert.equal(arpa(500, 0), null);
  assert.equal(arpa(null, 5), null);
});

test("churn status against goal 3% and limit 5%", () => {
  assert.equal(churnStatus(0, 5, 3), "goal");
  assert.equal(churnStatus(3, 5, 3), "goal");
  assert.equal(churnStatus(4.2, 5, 3), "ok");
  assert.equal(churnStatus(5, 5, 3), "ok");
  assert.equal(churnStatus(5.1, 5, 3), "over");
  assert.equal(churnStatus(null, 5, 3), "unknown");
});

test("trial to paid only counts accounts whose trial has ended", () => {
  const users = [
    { createdAt: iso(NOW - 2 * D), paid: false }, // still in trial: excluded
    { createdAt: iso(NOW - 10 * D), paid: true },
    { createdAt: iso(NOW - 20 * D), paid: false },
    { createdAt: iso(NOW - 30 * D), paid: false },
    { createdAt: iso(NOW - 36 * D), paid: true },
    { createdAt: iso(NOW - 40 * D), paid: true }, // older than 7+30 days: excluded
  ];
  assert.deepEqual(trialToPaid(users, NOW, 7, 30), { pct: 50, paid: 2, cohort: 4 });
  assert.deepEqual(trialToPaid([], NOW, 7, 30), { pct: null, paid: 0, cohort: 0 });
});

test("daily counts bucket by UTC day, oldest first, today included", () => {
  const counts = dailyCounts(
    [
      iso(NOW), // today
      iso(Date.parse("2026-12-19T00:00:01Z")), // today
      iso(Date.parse("2026-12-18T23:59:59Z")), // yesterday
      iso(NOW - 2 * D),
      iso(NOW - 10 * D), // outside 3 days
      null,
      "garbage",
      NOW + D, // future
    ],
    3,
    NOW,
  );
  assert.deepEqual(counts, [1, 1, 2]);
  assert.deepEqual(dayLabels(3, NOW), ["2026-12-17", "2026-12-18", "2026-12-19"]);
  assert.equal(perDay([1, 2, 4]), 2.3);
  assert.deepEqual(ratioSeries([1, 0, 3], [2, 0, 4]), [50, null, 75]);
});

test("health: churning, new, at risk, healthy, inactive", () => {
  const base = { createdAt: iso(NOW - 60 * D), lastCallAt: iso(NOW - D), paying: true, trial: false, failedPayment: false, cancelling: false };
  assert.equal(accountHealth(base, NOW).level, "healthy");
  assert.equal(accountHealth({ ...base, failedPayment: true }, NOW).level, "churning");
  assert.equal(accountHealth({ ...base, cancelling: true }, NOW).level, "churning");
  const risk = accountHealth({ ...base, lastCallAt: iso(NOW - 9 * D) }, NOW);
  assert.equal(risk.level, "at_risk");
  assert.match(risk.reasons[0], /no call in 9 days/);
  assert.equal(accountHealth({ ...base, lastCallAt: iso(NOW - 7 * D + 1000) }, NOW).level, "healthy");
  assert.equal(accountHealth({ ...base, lastCallAt: null }, NOW).reasons[0], "never placed a call");
  assert.equal(accountHealth({ ...base, paying: false, trial: true, lastCallAt: iso(NOW - 8 * D) }, NOW).level, "at_risk");
  assert.equal(accountHealth({ ...base, createdAt: iso(NOW - 2 * D), lastCallAt: null }, NOW).level, "new");
  assert.equal(accountHealth({ ...base, paying: false, lastCallAt: null }, NOW).level, "inactive");
  assert.equal(accountHealth({ ...base, paying: false }, NOW).level, "healthy");
});

test("expenses per month and profit", () => {
  const rows = [
    { month: "2026-12-01", amount_usd: "20.50" },
    { month: "2026-12-01", amount_usd: 79 },
    { month: "2026-11-01", amount_usd: 10 },
  ];
  assert.equal(monthKeyUtc(NOW), "2026-12-01");
  assert.equal(monthKeyUtc(NOW, -1), "2026-11-01");
  assert.equal(monthKeyUtc(Date.parse("2026-01-10T00:00:00Z"), -1), "2025-12-01");
  assert.equal(monthKeyUtc(NOW, 1), "2027-01-01");
  assert.equal(expensesForMonth(rows, "2026-12-01"), 99.5);
  assert.equal(expensesForMonth(rows, "2026-10-01"), 0);
  assert.equal(profit(500, 99.5), 400.5);
  assert.equal(profit(null, 10), null);
  assert.equal(profit(10, null), null);
});

test("expected month revenue drops cancellations ending this month", () => {
  const sub = (over) => ({
    user_id: Math.random().toString(36),
    plan: "starter",
    billing_cycle: "monthly",
    seats: 1,
    status: "active",
    current_period_end: iso(NOW + 10 * D),
    cancel_at_period_end: false,
    ...over,
  });
  const rows = [
    sub({}), // 49
    sub({ cancel_at_period_end: true, current_period_end: iso(NOW + 5 * D) }), // ends Dec 24: excluded
    sub({ cancel_at_period_end: true, current_period_end: iso(NOW + 20 * D) }), // ends in Jan: counted
    sub({ status: "trialing" }), // not paying
    sub({ plan: "pro", billing_cycle: "annual" }), // 95
  ];
  assert.equal(expectedMonthRevenue(rows, BILLING_CATALOG, NOW), 49 + 49 + 95);
});
