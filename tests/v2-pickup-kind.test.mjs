import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const amd = readFileSync(new URL('../lib/parallel-dial/handle-amd.ts', import.meta.url), 'utf8');
const answered = readFileSync(new URL('../lib/parallel-dial/handle-answered.ts', import.meta.url), 'utf8');
// The rule itself, lifted from the file so the test runs without the app's imports.
const body = amd.match(/export function pickupKind\(result: string\): PickupKind \{\n([\s\S]*?)\n\}/)[1];
const pickupKind = new Function('result', body);

test('voicemail and fax are left behind; people and unsure pickups are connected', () => {
  for (const r of ['machine', 'fax', 'fax_detected']) assert.equal(pickupKind(r), 'machine');
  for (const r of ['human', 'human_residence', 'human_business', 'not_sure', 'silence', 'silent']) assert.equal(pickupKind(r), 'person');
});

test('with detection on, a pickup alone never stops the other lines', () => {
  const start = answered.indexOf('if (sessionRow.amd_enabled) {');
  const end = answered.indexOf("const pendingStatus = 'connected';");
  assert.ok(start > 0 && end > start);
  assert.doesNotMatch(answered.slice(start, end), /cancelOtherLegs|is_winner: true/);
  assert.match(answered, /\['failed', 'canceled', 'voicemail'\]\.includes\(leg\.status\)/);
});
