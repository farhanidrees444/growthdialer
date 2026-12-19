import { test } from "node:test";
import assert from "node:assert/strict";
import { customersHref, inUserSegment, isUserSegment, userStripCounts } from "../lib/logic/users.ts";

const NOW = Date.parse("2026-12-19T12:00:00Z");
const D = 86_400_000;
const iso = (ms) => new Date(ms).toISOString();

const base = { createdAt: iso(NOW - 100 * D), lastCallAt: null, paying: false, trial: false, failed: false, seats: null, status: null, statusUpdatedAt: null };
const u = (patch) => ({ ...base, ...patch });

test("free / trialing / paying / past due partition every account", () => {
  const users = [
    u({}), // free, no row
    u({ status: "canceled", statusUpdatedAt: iso(NOW - 3 * D), seats: 1 }), // free + churned
    u({ status: "canceled", statusUpdatedAt: iso(NOW - 40 * D) }), // free, churned long ago
    u({ trial: true, status: "trialing", seats: 1 }),
    u({ paying: true, status: "active", seats: 3 }),
    u({ paying: true, status: "active", seats: null }), // counts as 1 seat
    u({ failed: true, status: "past_due", seats: 2 }),
  ];
  const c = userStripCounts(users, NOW);
  assert.equal(c.total, 7);
  assert.equal(c.free, 3);
  assert.equal(c.trialing, 1);
  assert.equal(c.paying, 2);
  assert.equal(c.pastDue, 1);
  assert.equal(c.free + c.trialing + c.paying + c.pastDue, c.total);
  assert.equal(c.payingSeats, 4);
  assert.equal(c.churned30d, 1);
});

test("paying wins over trial; trial wins over failed", () => {
  assert.equal(inUserSegment(u({ paying: true, trial: true }), "trialing", NOW), false);
  assert.equal(inUserSegment(u({ trial: true, failed: true }), "past_due", NOW), false);
  assert.equal(inUserSegment(u({ trial: true, failed: true }), "trialing", NOW), true);
});

test("new signups: today is the UTC day, 7d and 30d are rolling", () => {
  const users = [
    u({ createdAt: iso(Date.parse("2026-12-19T00:30:00Z")) }), // today
    u({ createdAt: iso(Date.parse("2026-12-18T23:30:00Z")) }), // yesterday, within 7d
    u({ createdAt: iso(NOW - 6.9 * D) }),
    u({ createdAt: iso(NOW - 8 * D) }),
    u({ createdAt: iso(NOW - 31 * D) }),
    u({ createdAt: "not a date" }),
    u({ createdAt: iso(NOW + D) }), // clock skew: ignored
  ];
  const c = userStripCounts(users, NOW);
  assert.equal(c.newToday, 1);
  assert.equal(c.new7d, 3);
  assert.equal(c.new30d, 4);
});

test("active 7d = a call in the last 7 days", () => {
  const users = [u({ lastCallAt: iso(NOW - D) }), u({ lastCallAt: iso(NOW - 7 * D + 1000) }), u({ lastCallAt: iso(NOW - 8 * D) }), u({})];
  assert.equal(userStripCounts(users, NOW).active7d, 2);
});

test("empty list and segment helpers", () => {
  const c = userStripCounts([], NOW);
  assert.equal(c.total, 0);
  assert.equal(c.payingSeats, 0);
  assert.equal(isUserSegment("paying"), true);
  assert.equal(isUserSegment("nope"), false);
  assert.equal(isUserSegment(undefined), false);
  assert.equal(customersHref("free"), "/customers?scope=all&segment=free");
  assert.equal(customersHref(), "/customers?scope=all");
});
