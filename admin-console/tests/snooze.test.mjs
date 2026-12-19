import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SNOOZE_OPTIONS,
  actionableReminders,
  addMonthsUtc,
  effectiveDueAt,
  isSnoozeKey,
  parseCustomSnooze,
  relativeTime,
  reminderState,
  snoozeUntil,
  sortOpenReminders,
} from "../lib/logic/snooze.ts";

const NOW = Date.parse("2026-12-19T12:00:00Z");
const H = 3_600_000;
const D = 86_400_000;
const iso = (ms) => new Date(ms).toISOString();

test("all reference snooze options exist, in order", () => {
  assert.deepEqual(
    SNOOZE_OPTIONS.map((o) => o.key),
    ["1h", "8h", "1d", "2d", "3d", "6d", "14d", "1m", "3m", "6m", "1y"],
  );
  assert.ok(isSnoozeKey("14d"));
  assert.ok(!isSnoozeKey("custom"));
  assert.ok(!isSnoozeKey(5));
});

test("fixed snoozes add exact durations", () => {
  assert.equal(snoozeUntil("1h", NOW), NOW + H);
  assert.equal(snoozeUntil("8h", NOW), NOW + 8 * H);
  assert.equal(snoozeUntil("1d", NOW), NOW + D);
  assert.equal(snoozeUntil("6d", NOW), NOW + 6 * D);
  assert.equal(snoozeUntil("14d", NOW), NOW + 14 * D);
});

test("month snoozes are calendar months and clamp to month end", () => {
  assert.equal(iso(snoozeUntil("1m", NOW)), "2027-01-19T12:00:00.000Z");
  assert.equal(iso(snoozeUntil("3m", NOW)), "2027-03-19T12:00:00.000Z");
  assert.equal(iso(snoozeUntil("6m", NOW)), "2027-06-19T12:00:00.000Z");
  assert.equal(iso(snoozeUntil("1y", NOW)), "2027-12-19T12:00:00.000Z");
  assert.equal(iso(addMonthsUtc(Date.parse("2027-01-31T09:30:00Z"), 1)), "2027-02-28T09:30:00.000Z");
  assert.equal(iso(addMonthsUtc(Date.parse("2028-01-31T00:00:00Z"), 1)), "2028-02-29T00:00:00.000Z");
  assert.equal(iso(addMonthsUtc(Date.parse("2026-11-30T00:00:00Z"), 3)), "2027-02-28T00:00:00.000Z");
  assert.equal(iso(addMonthsUtc(Date.parse("2026-03-15T00:00:00Z"), -3)), "2025-12-15T00:00:00.000Z");
});

test("custom snooze must parse, be in the future and within 5 years", () => {
  assert.equal(parseCustomSnooze("2026-12-20T09:00:00Z", NOW), Date.parse("2026-12-20T09:00:00Z"));
  assert.equal(parseCustomSnooze("2026-12-18T09:00:00Z", NOW), null);
  assert.equal(parseCustomSnooze("not a date", NOW), null);
  assert.equal(parseCustomSnooze("", NOW), null);
  assert.equal(parseCustomSnooze(undefined, NOW), null);
  assert.equal(parseCustomSnooze("2040-01-01T00:00:00Z", NOW), null);
});

test("reminder state: done, snoozed, overdue, due, upcoming", () => {
  assert.equal(reminderState({ due_at: iso(NOW - D), done_at: iso(NOW) }, NOW), "done");
  assert.equal(reminderState({ due_at: iso(NOW - D), snoozed_until: iso(NOW + H) }, NOW), "snoozed");
  assert.equal(reminderState({ due_at: iso(NOW - 2 * H) }, NOW), "overdue");
  assert.equal(reminderState({ due_at: iso(NOW - 30 * 60_000) }, NOW), "due");
  assert.equal(reminderState({ due_at: iso(NOW + 5 * H) }, NOW), "due");
  assert.equal(reminderState({ due_at: iso(NOW + 2 * D) }, NOW), "upcoming");
  // An expired snooze later than the due date makes it due from the snooze end.
  assert.equal(reminderState({ due_at: iso(NOW - 3 * D), snoozed_until: iso(NOW - 10 * 60_000) }, NOW), "due");
});

test("effective due is the later of due and snooze end", () => {
  assert.equal(effectiveDueAt({ due_at: iso(NOW), snoozed_until: iso(NOW + H) }), NOW + H);
  assert.equal(effectiveDueAt({ due_at: iso(NOW + D), snoozed_until: iso(NOW + H) }), NOW + D);
  assert.equal(effectiveDueAt({ due_at: iso(NOW), snoozed_until: null }), NOW);
});

test("sorting and actionable list skip done and snoozed", () => {
  const rows = [
    { id: "later", due_at: iso(NOW + 3 * D) },
    { id: "done", due_at: iso(NOW - D), done_at: iso(NOW) },
    { id: "overdue", due_at: iso(NOW - 5 * H) },
    { id: "snoozed", due_at: iso(NOW - 5 * H), snoozed_until: iso(NOW + 2 * H) },
    { id: "due", due_at: iso(NOW + H) },
  ];
  assert.deepEqual(sortOpenReminders(rows).map((r) => r.id), ["overdue", "due", "snoozed", "later"]);
  assert.deepEqual(actionableReminders(rows, NOW).map((r) => r.id), ["overdue", "due"]);
});

test("relative time", () => {
  assert.equal(relativeTime(NOW + 30_000, NOW), "now");
  assert.equal(relativeTime(NOW + 3 * H, NOW), "in 3h");
  assert.equal(relativeTime(NOW - 2 * D, NOW), "2d ago");
  assert.equal(relativeTime(NOW + 15 * 60_000, NOW), "in 15m");
  assert.equal(relativeTime(NOW - 90 * D, NOW), "3mo ago");
});

test("reminder outcomes: late snoozes, the others close with a follow-up", async () => {
  const { reminderOutcomePlan, isReminderOutcome, appendNote } = await import("../lib/logic/snooze.ts");
  const now = Date.parse("2026-12-19T12:00:00Z");
  const late = reminderOutcomePlan("late", "Demo with Acme", now);
  assert.equal(late.complete, false);
  assert.equal(late.snoozeUntil, now + 600_000);
  assert.equal(late.followUp, null);
  const ns = reminderOutcomePlan("no_show", "Demo with Acme", now);
  assert.equal(ns.complete, true);
  assert.equal(ns.followUp.title, "No-show follow-up: Demo with Acme");
  assert.equal(ns.followUp.dueAt, now + 86_400_000);
  assert.equal(reminderOutcomePlan("after_demo", "X", now).followUp.dueAt, now + 7_200_000);
  assert.equal(reminderOutcomePlan("demo", "X", now).followUp.dueAt, now + 2 * 86_400_000);
  assert.equal(isReminderOutcome("late"), true);
  assert.equal(isReminderOutcome("nope"), false);
  assert.equal(appendNote(null, "a"), "a");
  assert.equal(appendNote("x\n", "a"), "x\na");
  assert.equal(appendNote("y".repeat(5000), "a").length, 5000);
});
