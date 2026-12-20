import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeDay, callResult, contactLabel, formatDuration, mergeLegs } from '../lib/v2/call-view.ts';

const base = { status: 'completed', disposition: null, answered_at: null, duration_seconds: 0, from_number: '+15550001', to_number: '+15550002', lead_id: null };
const rows = [
  { ...base, id: '1', direction: 'outbound', answered_at: '2026-12-20T10:00:05Z', duration_seconds: 120, created_at: '2026-12-20T10:00:00Z', disposition: 'meeting_booked' },
  { ...base, id: '2', direction: 'outbound', created_at: '2026-12-20T10:30:00Z' },
  { ...base, id: '3', direction: 'inbound', created_at: '2026-12-20T11:00:00Z' },
  { ...base, id: '4', direction: 'inbound', created_at: '2026-12-20T11:05:00Z', answered_at: '2026-12-20T11:05:20Z', disposition: 'voicemail' },
  // 23:30 UTC on the 19th is already the 20th in Karachi (UTC+5).
  { ...base, id: '5', direction: 'outbound', created_at: '2026-12-19T23:30:00Z', answered_at: '2026-12-19T23:30:09Z', duration_seconds: 60 },
];

test('one day summary in the user time zone', () => {
  const s = summarizeDay(rows, 'Asia/Karachi', '2026-12-20');
  assert.equal(s.calls, 5);
  assert.equal(s.outgoing, 3);
  assert.equal(s.incoming, 2);
  assert.equal(s.connected, 2);
  assert.equal(s.connectRate, 40);
  assert.equal(s.talkSeconds, 180);
  assert.equal(s.meetings, 1);
  assert.equal(s.byHour[15].calls, 2); // 10:00 and 10:30 UTC = 3 PM Karachi
  assert.equal(s.byHour[4].connected, 1); // 23:30 UTC = 4:30 AM Karachi
});

test('UTC day excludes the late-night call', () => {
  assert.equal(summarizeDay(rows, 'UTC', '2026-12-20').calls, 4);
});

test('results and labels', () => {
  assert.equal(callResult(rows[0]), 'connected');
  assert.equal(callResult(rows[1]), 'no_answer');
  assert.equal(callResult(rows[2]), 'missed');
  assert.equal(callResult(rows[3]), 'voicemail');
  assert.equal(contactLabel(rows[2]), '+15550001');
  assert.equal(contactLabel({ ...rows[0], leads: { name: 'Jack' } }), 'Jack');
  assert.equal(contactLabel({ ...rows[2], from_number: 'Restricted@4.55.28.33:5060' }), 'Hidden number');
  assert.equal(formatDuration(252), '4:12');
});

test('legs of one call merge into one row', () => {
  const legs = [
    { ...base, id: 'a', direction: 'outbound', created_at: '2026-12-20T06:00:13Z', answered_at: '2026-12-20T06:00:14Z', duration_seconds: 32 },
    { ...base, id: 'b', direction: 'outbound', created_at: '2026-12-20T06:00:08Z', lead_id: 'lead-1' },
    { ...base, id: 'c', direction: 'inbound', created_at: '2026-12-20T06:00:10Z' },
    { ...base, id: 'd', direction: 'outbound', created_at: '2026-12-20T05:08:00Z' },
  ];
  const merged = mergeLegs(legs);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, 'a');
  assert.equal(merged[0].lead_id, 'lead-1');
});
