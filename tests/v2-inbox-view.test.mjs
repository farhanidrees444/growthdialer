import test from 'node:test';
import assert from 'node:assert/strict';
import { inboxThreads, waitingCount } from '../lib/v2/inbox-view.ts';

const c = (id, direction, result, number, at, contact = number) => ({ id, direction, result, number, at, contact });
// Newest first.
const calls = [
  c('6', 'outgoing', 'connected', '+15550001', '2026-12-20T12:00:00Z'),
  c('5', 'incoming', 'missed', '+15550001', '2026-12-20T11:00:00Z'),
  c('4', 'incoming', 'voicemail', '+15550002', '2026-12-20T10:30:00Z'),
  c('3', 'incoming', 'missed', '+15550002', '2026-12-20T10:00:00Z'),
  c('2', 'incoming', 'missed', null, '2026-12-20T09:00:00Z', 'Hidden number'),
  c('1', 'incoming', 'missed', null, '2026-12-20T08:00:00Z', 'Hidden number'),
  c('0', 'incoming', 'connected', '+15550003', '2026-12-20T07:00:00Z'),
];

test('one line per caller, hidden callers separate, answered calls left out', () => {
  const threads = inboxThreads(calls);
  assert.equal(threads.length, 4);
  assert.equal(threads.find((t) => t.key === '+15550002').count, 2);
  assert.equal(threads.find((t) => t.key === '+15550002').latest.result, 'voicemail');
});

test('a caller you reached afterwards is not waiting', () => {
  assert.equal(inboxThreads(calls).find((t) => t.key === '+15550001').returned, true);
  assert.equal(waitingCount(calls), 1); // the two hidden missed calls leave nothing to do
  assert.equal(waitingCount([]), 0);
});

test('a missed call from a hidden number is listed but nobody waits for it', () => {
  const hidden = [{ id: 'h1', contact: 'Hidden number', number: null, direction: 'incoming', result: 'missed', at: '2026-12-21T10:00:00Z' }];
  assert.equal(inboxThreads(hidden).length, 1);
  assert.equal(waitingCount(hidden), 0);
  assert.equal(waitingCount([{ ...hidden[0], result: 'voicemail' }]), 1);
});

test('a caller marked as done stops waiting, until they call again', () => {
  const done = [{ ...c('9', 'incoming', 'voicemail', '+15550009', '2026-12-20T10:00:00Z'), handled: true }];
  assert.equal(inboxThreads(done)[0].handled, true);
  assert.equal(waitingCount(done), 0);
  const again = [c('10', 'incoming', 'missed', '+15550009', '2026-12-20T11:00:00Z'), ...done];
  assert.equal(inboxThreads(again)[0].handled, false);
  assert.equal(waitingCount(again), 1);
});
