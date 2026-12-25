import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FUNNEL_STEPS,
  activationStep,
  computeFunnel,
  parseFunnelWindow,
  weakFunnelSteps,
} from "../lib/logic/funnel.ts";

const u = (id, flags = {}) => ({
  id,
  hasNumber: false,
  hasLeads: false,
  placedCall: false,
  connectedCall: false,
  paid: false,
  ...flags,
});
const all = { hasNumber: true, hasLeads: true, placedCall: true, connectedCall: true, paid: true };

test("window parsing accepts 7/30/90 only, defaults to 30", () => {
  assert.equal(parseFunnelWindow("7"), 7);
  assert.equal(parseFunnelWindow("90"), 90);
  assert.equal(parseFunnelWindow(["30", "7"]), 30);
  assert.equal(parseFunnelWindow("14"), 30);
  assert.equal(parseFunnelWindow(undefined), 30);
  assert.equal(parseFunnelWindow("abc"), 30);
});

test("empty cohort: zero counts, no biggest drop", () => {
  const r = computeFunnel([]);
  assert.equal(r.signups, 0);
  assert.equal(r.steps.length, FUNNEL_STEPS.length);
  assert.ok(r.steps.every((s) => s.count === 0 && s.pctOfSignups === 0));
  assert.equal(r.biggestDropKey, null);
});

test("activation step is the furthest step reached in order", () => {
  assert.equal(activationStep(u("a")), "signed_up");
  assert.equal(activationStep(u("a", { hasNumber: true })), "has_number");
  assert.equal(activationStep(u("a", { hasNumber: true, hasLeads: true, placedCall: true })), "first_call");
  assert.equal(activationStep(u("a", all)), "paid");
  // Paid without the earlier steps does not skip ahead.
  assert.equal(activationStep(u("a", { paid: true })), "signed_up");
  assert.equal(activationStep(u("a", { hasNumber: true, placedCall: true })), "has_number");
});

test("strict counts are monotonic with correct percentages", () => {
  const users = [
    u("1", all),
    u("2", { hasNumber: true, hasLeads: true, placedCall: true, connectedCall: true }),
    u("3", { hasNumber: true, hasLeads: true, placedCall: true }),
    u("4", { hasNumber: true, hasLeads: true }),
    u("5", { hasNumber: true }),
    u("6", { hasNumber: true }),
    u("7"),
    u("8"),
    u("9", { paid: true }), // paid but never set up: counts only as signed up
    u("10"),
  ];
  const r = computeFunnel(users);
  assert.deepEqual(
    r.steps.map((s) => s.count),
    [10, 6, 4, 3, 2, 1],
  );
  for (let i = 1; i < r.steps.length; i++) assert.ok(r.steps[i].count <= r.steps[i - 1].count);
  assert.equal(r.steps[0].pctOfSignups, 100);
  assert.equal(r.steps[0].pctOfPrevious, 100);
  assert.equal(r.steps[1].pctOfSignups, 60);
  assert.equal(r.steps[2].pctOfPrevious, 66.7);
  assert.equal(r.steps[2].dropFromPrevious, 2);
  assert.equal(r.steps[5].pctOfSignups, 10);
  assert.equal(r.steps[5].pctOfPrevious, 50);
});

test("biggest drop is the worst step-to-step conversion", () => {
  // 10 → 9 number → 2 leads → 2 calls → 2 connected → 1 paid
  const users = [
    ...Array.from({ length: 7 }, (_, i) => u(`n${i}`, { hasNumber: true })),
    u("l1", { hasNumber: true, hasLeads: true, placedCall: true, connectedCall: true }),
    u("l2", all),
    u("x"),
  ];
  const r = computeFunnel(users);
  assert.deepEqual(r.steps.map((s) => s.count), [10, 9, 2, 2, 2, 1]);
  assert.equal(r.biggestDropKey, "has_leads"); // 22.2% beats paid's 50%
});

test("biggest drop ties go to the larger absolute loss", () => {
  // 8 → 4 (50%, −4) → 2 (50%, −2) → 2 → 2 → 2
  const users = [
    ...Array.from({ length: 4 }, (_, i) => u(`s${i}`)),
    ...Array.from({ length: 2 }, (_, i) => u(`n${i}`, { hasNumber: true })),
    ...Array.from({ length: 2 }, (_, i) => u(`l${i}`, all)),
  ];
  const r = computeFunnel(users);
  assert.equal(r.biggestDropKey, "has_number");
});

test("no drop anywhere means no biggest drop", () => {
  const r = computeFunnel([u("1", all), u("2", all)]);
  assert.equal(r.biggestDropKey, null);
});

test("weak steps need a minimum sample and fall under the threshold", () => {
  const users = [
    ...Array.from({ length: 9 }, (_, i) => u(`s${i}`)),
    u("n", { hasNumber: true }), // 10 → 1 = 10%
  ];
  const r = computeFunnel(users);
  const weak = weakFunnelSteps(r, 20);
  assert.deepEqual(weak.map((s) => s.key), ["has_number"]);
  // Later steps have a previous count of 1 (< 5): ignored as noise.
  assert.equal(weakFunnelSteps(computeFunnel([u("a"), u("b")]), 20).length, 0);
});

test("a calling line: own number, the shared trial number, or a call out", async () => {
  const { hasCallingLine, TRIAL_OPENED } = await import("../lib/logic/funnel.ts");
  // Trial accounts call from the shared number, so they have a line without buying one.
  assert.equal(hasCallingLine({ ownsNumber: false, createdAt: "2026-12-25T09:00:00.000Z" }), true);
  assert.equal(hasCallingLine({ ownsNumber: false, createdAt: TRIAL_OPENED }), true);
  // Older accounts need a number of their own, or proof they called out.
  assert.equal(hasCallingLine({ ownsNumber: false, createdAt: "2026-12-20T09:00:00.000Z" }), false);
  assert.equal(hasCallingLine({ ownsNumber: true, createdAt: "2026-12-20T09:00:00.000Z" }), true);
  assert.equal(hasCallingLine({ ownsNumber: false, createdAt: "2026-12-20T09:00:00.000Z", placedCall: true }), true);
  // Unknown signup date reads as no line.
  assert.equal(hasCallingLine({ ownsNumber: false, createdAt: null }), false);
  assert.equal(hasCallingLine({ ownsNumber: false, createdAt: "not a date" }), false);
});

test("trial signups are no longer all stopped at the number step", async () => {
  const { hasCallingLine } = await import("../lib/logic/funnel.ts");
  const trial = (id, flags) => u(id, { hasNumber: hasCallingLine({ ownsNumber: false, createdAt: "2026-12-25T10:00:00.000Z" }), ...flags });
  const r = computeFunnel([trial("a"), trial("b", { hasLeads: true }), trial("c", { hasLeads: true, placedCall: true })]);
  const byKey = Object.fromEntries(r.steps.map((s) => [s.key, s.count]));
  assert.equal(byKey.has_number, 3);
  assert.equal(byKey.has_leads, 2);
  assert.equal(byKey.first_call, 1);
  assert.notEqual(r.biggestDropKey, "has_number");
});
