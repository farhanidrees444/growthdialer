import test from 'node:test';
import assert from 'node:assert/strict';
import { callWords, joinNotes, splitNotes, timelineRows } from '../lib/v2/timeline.ts';

const call = (id, day, more = {}) => ({ kind: 'call', id, at: `2026-12-${day}T10:00:00Z`, direction: 'outgoing', result: 'no_answer', outcome: null, seconds: 0, notes: null, summary: null, recorded: false, ...more });

test('unanswered calls in a row become one line, anything else keeps its place', () => {
  const rows = timelineRows([call('a', '18'), call('b', '19'), { kind: 'note', id: 'n', at: '2026-12-20T09:00:00Z', body: 'Ask for Sara' }, call('c', '21'), call('d', '22'), call('e', '23')]);
  assert.deepEqual(rows.map((r) => r.kind), ['tries', 'note', 'tries']);
  assert.equal(rows[0].count, 3); assert.equal(rows[0].at, '2026-12-23T10:00:00Z'); assert.equal(rows[0].first, '2026-12-21T10:00:00Z');
});
test('an unanswered call with a note or a result is never hidden in the count', () => {
  const rows = timelineRows([call('a', '18', { notes: 'Office closed' }), call('b', '19'), call('c', '20', { outcome: 'wrong_number' })]);
  assert.deepEqual(rows.map((r) => r.kind), ['call', 'call', 'call']);
});
test('calls are told in words', () => {
  const len = (s) => `${s}s`;
  assert.equal(callWords({ direction: 'outgoing', result: 'connected', seconds: 61 }, len), 'You called, talked 61s');
  assert.equal(callWords({ direction: 'incoming', result: 'missed', seconds: 0 }, len), 'They called, you missed it');
});
test('notes a person wrote are kept apart from lines added after calls, and come back together', () => {
  const notes = 'Industry: Dental\nPrefers mornings\n[Dec 21, 3:10 PM · Interested] Wants pricing\nsecond line of the call note\n[Dec 23, 9:00 AM · Voicemail] Left a message';
  const { own, logged } = splitNotes(notes);
  assert.equal(own, 'Industry: Dental\nPrefers mornings');
  assert.ok(logged.startsWith('[Dec 21') && logged.includes('second line'));
  assert.equal(joinNotes('Prefers evenings', logged).split('\n')[0], 'Prefers evenings');
  assert.deepEqual(splitNotes(null), { own: '', logged: '' });
});
