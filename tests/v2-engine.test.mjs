import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_STATE, reduce, reasonFromCause, defaultEndReason, talkSeconds, reconnectDelayMs,
} from '../lib/v2/engine/machine.ts';

const run = (events, start = INITIAL_STATE) => events.reduce(reduce, start);

test('line goes offline → connecting → ready and back', () => {
  let s = run([{ type: 'LINE_CONNECTING' }]);
  assert.equal(s.line, 'connecting');
  s = reduce(s, { type: 'LINE_READY' });
  assert.equal(s.line, 'ready');
  s = reduce(s, { type: 'LINE_LOST', error: 'socket closed' });
  assert.equal(s.line, 'connecting');
  assert.equal(s.lineError, 'socket closed');
  assert.equal(reduce(s, { type: 'LINE_READY' }).lineError, null);
});

test('incoming call: ring, accept, talk, end', () => {
  let s = run([{ type: 'INCOMING', id: 'a', number: '+15550001', at: 1000 }]);
  assert.equal(s.call.phase, 'ringing');
  s = reduce(s, { type: 'ANSWERED', id: 'a', at: 4000 });
  assert.equal(s.call.phase, 'active');
  s = reduce(s, { type: 'ENDED', id: 'a', at: 64_000 });
  assert.equal(s.call.phase, 'ended');
  assert.equal(s.call.endReason, 'completed');
  assert.equal(talkSeconds(s.call, 99_000), 60);
  assert.equal(reduce(s, { type: 'CLEAR' }).call, null);
});

test('incoming call that is never answered is missed; declined when the user declines', () => {
  const ringing = run([{ type: 'INCOMING', id: 'a', number: '+15550001', at: 0 }]);
  assert.equal(reduce(ringing, { type: 'ENDED', id: 'a', at: 9 }).call.endReason, 'missed');
  assert.equal(defaultEndReason(ringing.call, 'decline'), 'declined');
});

test('outgoing call: dial, no answer; busy from cause', () => {
  const dialing = run([{ type: 'DIAL', id: 'o', number: '+15550002', at: 0 }]);
  assert.equal(dialing.call.phase, 'dialing');
  assert.equal(reduce(dialing, { type: 'ENDED', id: 'o', at: 5 }).call.endReason, 'no_answer');
  assert.equal(reasonFromCause('USER_BUSY', dialing.call), 'busy');
  assert.equal(reasonFromCause('NORMAL_CLEARING', dialing.call), null);
  assert.equal(defaultEndReason(dialing.call, 'hangup'), 'cancelled');
});

test('a second call never replaces a live call', () => {
  const s = run([
    { type: 'INCOMING', id: 'a', number: '+1', at: 0 },
    { type: 'ANSWERED', id: 'a', at: 1 },
    { type: 'INCOMING', id: 'b', number: '+2', at: 2 },
    { type: 'DIAL', id: 'c', number: '+3', at: 3 },
  ]);
  assert.equal(s.call.id, 'a');
  assert.equal(s.call.phase, 'active');
});

test('events for another call id are ignored', () => {
  const s = run([
    { type: 'DIAL', id: 'o', number: '+1', at: 0 },
    { type: 'ANSWERED', id: 'x', at: 1 },
    { type: 'ENDED', id: 'x', at: 2 },
  ]);
  assert.equal(s.call.phase, 'dialing');
});

test('hold, resume, mute and id change', () => {
  let s = run([
    { type: 'DIAL', id: 'tmp', number: '+1', at: 0 },
    { type: 'CALL_ID', from: 'tmp', to: 'v3:real' },
    { type: 'ANSWERED', id: 'v3:real', at: 1 },
    { type: 'HELD', id: 'v3:real' },
  ]);
  assert.equal(s.call.phase, 'held');
  s = run([{ type: 'RESUMED', id: 'v3:real' }, { type: 'MUTED', id: 'v3:real', muted: true }], s);
  assert.equal(s.call.phase, 'active');
  assert.equal(s.call.muted, true);
  assert.equal(reduce(s, { type: 'ENDED', id: 'v3:real', at: 9 }).call.muted, false);
});

test('ended is final and duplicates are harmless', () => {
  const ended = run([
    { type: 'DIAL', id: 'o', number: '+1', at: 0 },
    { type: 'ENDED', id: 'o', at: 5, reason: 'busy' },
    { type: 'ENDED', id: 'o', at: 6, reason: 'failed' },
    { type: 'ANSWERED', id: 'o', at: 7 },
  ]);
  assert.equal(ended.call.endReason, 'busy');
  assert.equal(ended.call.phase, 'ended');
  // A new call may start straight after an ended one, without CLEAR.
  assert.equal(reduce(ended, { type: 'INCOMING', id: 'n', number: '+2', at: 8 }).call.id, 'n');
});

test('reconnect backs off and caps', () => {
  assert.deepEqual([0, 1, 2, 3, 9].map(reconnectDelayMs), [1000, 2000, 5000, 10000, 10000]);
});
