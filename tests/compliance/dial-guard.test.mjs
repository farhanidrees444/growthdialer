import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateDial,
  isWithinCallingWindow,
  isLeadDnc,
  parseRecordingConsentMode,
  planRecording,
  DIAL_BLOCK_MESSAGES,
} from "../../lib/compliance/dial-rules.ts";
import { getAreaInfo } from "../../lib/utils/timezone.ts";

// 2026-07-15 16:00 UTC = 12:00 New York (EDT), 09:00 Los Angeles (PDT)
const NOON_NY = new Date("2026-07-15T16:00:00Z");
// 2026-07-16 02:30 UTC = 22:30 New York, 19:30 Los Angeles
const LATE_NY = new Date("2026-07-16T02:30:00Z");
// 2026-07-15 11:59 UTC = 07:59 New York (one minute before window)
const EARLY_NY = new Date("2026-07-15T11:59:00Z");

test("calling window is 08:00–20:59 destination-local", () => {
  assert.equal(isWithinCallingWindow("America/New_York", NOON_NY), true);
  assert.equal(isWithinCallingWindow("America/New_York", LATE_NY), false);
  assert.equal(isWithinCallingWindow("America/New_York", EARLY_NY), false);
  assert.equal(isWithinCallingWindow("America/New_York", new Date("2026-07-15T12:00:00Z")), true);
  assert.equal(isWithinCallingWindow("America/New_York", new Date("2026-07-16T00:59:00Z")), true);
  assert.equal(isWithinCallingWindow("America/New_York", new Date("2026-07-16T01:00:00Z")), false);
  // Midnight must not be treated as hour 24 → still outside.
  assert.equal(isWithinCallingWindow("America/New_York", new Date("2026-07-16T04:00:00Z")), false);
});

test("guard uses area-code timezone of the destination", () => {
  const ny = getAreaInfo("+12125551234");
  const la = getAreaInfo("+13105551234");
  assert.equal(ny?.tz, "America/New_York");
  const late = evaluateDial({ dnc: false, area: ny, now: LATE_NY });
  assert.equal(late.allowed, false);
  assert.equal(late.allowed ? null : late.reason, "calling_hours");
  assert.equal(late.allowed ? null : late.message, DIAL_BLOCK_MESSAGES.calling_hours);
  // Same instant is 19:30 in LA → allowed.
  assert.equal(evaluateDial({ dnc: false, area: la, now: LATE_NY }).allowed, true);
});

test("DNC blocks regardless of time; unknown timezone is allowed", () => {
  const ny = getAreaInfo("+12125551234");
  const dnc = evaluateDial({ dnc: true, area: ny, now: NOON_NY });
  assert.equal(dnc.allowed, false);
  assert.equal(dnc.allowed ? null : dnc.reason, "dnc");
  const intl = evaluateDial({ dnc: false, area: getAreaInfo("+442071234567"), now: LATE_NY });
  assert.equal(intl.allowed, true);
  assert.equal(intl.allowed && intl.unknownTimezone, true);
  assert.equal(isLeadDnc({ dnc: true }), true);
  assert.equal(isLeadDnc({ dnc: false, status: "do_not_call" }), true);
  assert.equal(isLeadDnc({ dnc: false, status: "new" }), false);
  assert.equal(isLeadDnc(null), false);
});

test("recording consent modes", () => {
  assert.equal(parseRecordingConsentMode(undefined), "off");
  assert.equal(parseRecordingConsentMode("bogus"), "off");
  assert.equal(parseRecordingConsentMode("announce"), "announce");
  assert.deepEqual(planRecording("off", "CA"), { record: true, announce: false });
  assert.deepEqual(planRecording("announce", "TX"), { record: true, announce: true });
  assert.deepEqual(planRecording("no_record_all_party_states", "CA"), { record: false, announce: false });
  assert.deepEqual(planRecording("no_record_all_party_states", "TX"), { record: true, announce: false });
  assert.deepEqual(planRecording("no_record_all_party_states", null), { record: true, announce: false });
});

test("fictional 555-01xx sample numbers are never dialable", async () => {
  const { isSamplePhone } = await import("../../lib/compliance/dial-rules.ts");
  assert.equal(isSamplePhone("+12025550101"), true);
  assert.equal(isSamplePhone("(212) 555-0199"), true);
  assert.equal(isSamplePhone("2125550100"), true);
  assert.equal(isSamplePhone("+12125550200"), false);
  assert.equal(isSamplePhone("+12125551234"), false);
  assert.equal(isSamplePhone("+442071234567"), false);
  assert.equal(isSamplePhone(null), false);

  const ny = getAreaInfo("+12125550101");
  const blocked = evaluateDial({ dnc: false, sample: true, area: ny, now: NOON_NY });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.allowed ? null : blocked.reason, "sample");
});
