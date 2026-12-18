import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DAILY_CALLER_ID_CAP,
  CALLER_ID_CAP_MESSAGE,
  selectCallerNumber,
  remainingCapacity,
  utcDayStartIso,
  isUnderCap,
} from "../../lib/dialer/caller-id-caps.ts";

const A = { phone_number: "+12125550001", is_default: true };  // NY 212
const B = { phone_number: "+12125550002", is_default: false }; // NY 212
const C = { phone_number: "+13105550003", is_default: false }; // CA 310

// Lead in 212: A,B exact; C none.
const tier212 = (n) => (n.phone_number.startsWith("+1212") ? 0 : 2);
const counts = (map) => (p) => map[p] ?? 0;

test("default cap is 100 and message is vendor-neutral", () => {
  assert.equal(DAILY_CALLER_ID_CAP, 100);
  assert.match(CALLER_ID_CAP_MESSAGE, /safe calling limit/);
  assert.doesNotMatch(CALLER_ID_CAP_MESSAGE, /telnyx|supabase|twilio/i);
});

test("no numbers → null, not capped", () => {
  const r = selectCallerNumber([], { tierOf: tier212, callsTodayOf: () => 0 });
  assert.equal(r.number, null);
  assert.equal(r.allCapped, false);
});

test("local presence beats lower call count", () => {
  const r = selectCallerNumber([C, A], {
    tierOf: tier212,
    callsTodayOf: counts({ [A.phone_number]: 50, [C.phone_number]: 0 }),
  });
  assert.equal(r.number, A);
  assert.equal(r.tier, 0);
});

test("within a tier, fewest calls today wins (rotation)", () => {
  const r = selectCallerNumber([A, B], {
    tierOf: tier212,
    callsTodayOf: counts({ [A.phone_number]: 10, [B.phone_number]: 3 }),
  });
  assert.equal(r.number, B);
  assert.equal(r.callsToday, 3);
});

test("ties prefer default, then list order", () => {
  const r1 = selectCallerNumber([B, A], { tierOf: tier212, callsTodayOf: () => 5 });
  assert.equal(r1.number, A);
  const B2 = { phone_number: "+12125550009", is_default: false };
  const r2 = selectCallerNumber([B, B2], { tierOf: tier212, callsTodayOf: () => 5 });
  assert.equal(r2.number, B);
});

test("capped local number is skipped for next tier", () => {
  const r = selectCallerNumber([A, C], {
    tierOf: tier212,
    callsTodayOf: counts({ [A.phone_number]: 100, [C.phone_number]: 99 }),
  });
  assert.equal(r.number, C);
  assert.equal(r.tier, 2);
});

test("cap boundary: 99 allowed, 100 blocked", () => {
  assert.equal(isUnderCap(99), true);
  assert.equal(isUnderCap(100), false);
  assert.equal(isUnderCap(101), false);
});

test("every number at/over cap → allCapped", () => {
  const r = selectCallerNumber([A, B, C], { tierOf: tier212, callsTodayOf: () => 100 });
  assert.equal(r.number, null);
  assert.equal(r.allCapped, true);
});

test("custom cap is honored", () => {
  const r = selectCallerNumber([A], { tierOf: tier212, callsTodayOf: () => 3, cap: 3 });
  assert.equal(r.allCapped, true);
});

test("sequential picks with counting spread across numbers", () => {
  const map = {};
  const picks = [];
  for (let i = 0; i < 4; i++) {
    const r = selectCallerNumber([A, B, C], { tierOf: () => 2, callsTodayOf: counts(map), cap: 2 });
    if (r.allCapped) { picks.push(null); continue; }
    picks.push(r.number.phone_number);
    map[r.number.phone_number] = (map[r.number.phone_number] ?? 0) + 1;
  }
  assert.deepEqual(picks, [A.phone_number, B.phone_number, C.phone_number, A.phone_number]);
});

test("remainingCapacity sums headroom, never negative", () => {
  const m = { a: 98, b: 150, c: 0 };
  assert.equal(remainingCapacity(["a", "b", "c"], counts(m)), 2 + 0 + 100);
});

test("utcDayStartIso is midnight UTC of the given instant", () => {
  assert.equal(utcDayStartIso(new Date("2026-12-19T23:59:59Z")), "2026-12-19T00:00:00.000Z");
  assert.equal(utcDayStartIso(new Date("2026-12-20T00:00:00Z")), "2026-12-20T00:00:00.000Z");
  // 7pm in New York on Dec 19 is already Dec 20 UTC.
  assert.equal(utcDayStartIso(new Date("2026-12-19T19:00:00-05:00")), "2026-12-20T00:00:00.000Z");
});
