import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeRange, lastDays } from '../lib/v2/report-view.ts';
import { localDayHour } from '../lib/v2/call-view.ts';

const karachi = (iso) => localDayHour(iso, 'Asia/Karachi');
const utc = (iso) => localDayHour(iso, 'UTC');

const calls = [
  { direction: 'outgoing', result: 'connected', disposition: 'meeting_booked', seconds: 120, at: '2026-12-20T10:00:00Z' },
  { direction: 'outgoing', result: 'no_answer', disposition: null, seconds: 0, at: '2026-12-20T10:30:00Z' },
  { direction: 'outgoing', result: 'connected', disposition: 'not_interested', seconds: 60, at: '2026-12-19T12:00:00Z' },
  { direction: 'incoming', result: 'connected', disposition: 'callback', seconds: 30, at: '2026-12-20T11:00:00Z' },
  { direction: 'incoming', result: 'voicemail', disposition: 'voicemail', seconds: 0, at: '2026-12-20T11:05:00Z' },
  { direction: 'incoming', result: 'missed', disposition: 'missed', seconds: 0, at: '2026-12-20T11:06:00Z' },
  // 23:30 UTC on the 12th is the 13th in Karachi: outside a 7-day range ending on the 20th? No: 14..20, so excluded.
  { direction: 'outgoing', result: 'connected', disposition: null, seconds: 500, at: '2026-12-12T23:30:00Z' },
];

test('lastDays lists local days oldest first and crosses months', () => {
  assert.deepEqual(lastDays('2026-12-02', 3), ['2026-11-30', '2026-12-01', '2026-12-02']);
});

test('range report counts outgoing, incoming and results', () => {
  const r = summarizeRange(calls, karachi, '2026-12-20', 7);
  assert.equal(r.outgoing, 3);
  assert.equal(r.connected, 2);
  assert.equal(r.connectRate, 67);
  assert.equal(r.talkSeconds, 210);
  assert.equal(r.avgTalkSeconds, 70);
  assert.equal(r.positive, 2);
  assert.equal(r.meetings, 1);
  assert.deepEqual(r.incoming, { total: 3, answered: 1, missed: 1, voicemail: 1 });
  assert.equal(r.byDay.length, 7);
  assert.deepEqual(r.byDay[6], { day: '2026-12-20', calls: 2, connected: 1 });
  assert.deepEqual(r.byDay[5], { day: '2026-12-19', calls: 1, connected: 1 });
  // 10:00 UTC is 15:00 in Karachi.
  assert.deepEqual(r.byHour[15], { hour: 15, calls: 2, connected: 1 });
  assert.equal(r.results[0].count, 1);
  // System results (missed, a caller's voicemail) are not listed as picked results.
  assert.deepEqual(r.results.map((x) => x.key).sort(), ['callback', 'meeting_booked', 'not_interested']);
});

test('an empty range gives zeros, not NaN', () => {
  const r = summarizeRange([], utc, '2026-12-20', 30);
  assert.equal(r.connectRate, 0);
  assert.equal(r.avgTalkSeconds, 0);
  assert.equal(r.byDay.length, 30);
});
