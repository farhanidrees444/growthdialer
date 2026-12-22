import test from 'node:test';
import assert from 'node:assert/strict';
import { homeHeadline, setupSteps, hourName } from '../lib/v2/home-view.ts';

const day = (calls, connected, bestHour = 10) => ({
  calls, outgoing: calls, incoming: 0, connected, connectRate: 0, talkSeconds: 0, avgTalkSeconds: 0, meetings: 0, positive: 0,
  byHour: Array.from({ length: 24 }, (_, hour) => ({ hour, calls: hour === bestHour ? calls : 0, connected: hour === bestHour ? connected : 0 })),
});

test('a quiet day says so and points at what is waiting', () => {
  assert.deepEqual(homeHeadline(day(0, 0), 3, 0), ['No calls yet today.', '3 callers are waiting for a call back.']);
  assert.deepEqual(homeHeadline(day(0, 0), 0, 1), ['No calls yet today.', '1 call back is due today.']);
});

test('calls without a pickup are not called conversations', () => {
  assert.equal(homeHeadline(day(12, 0), 0, 0)[0], '12 calls today, nobody picked up yet.');
});

test('conversations and the best hour come from the real numbers', () => {
  assert.deepEqual(homeHeadline(day(40, 5, 14), 0, 0), ['5 conversations so far today.', 'Your best hour was 2 pm.']);
  assert.equal(homeHeadline(day(3, 1), 0, 0)[0], '1 conversation so far today.');
  assert.equal(homeHeadline(day(40, 5, 14), 2, 1)[1], '1 call back is due today.');
  assert.equal(hourName(0), '12 am');
});

test('the checklist names the next step and ends when all three are done', () => {
  assert.equal(setupSteps({ hasNumber: false, hasLeads: false, hasCalled: false }).next?.key, 'number');
  assert.equal(setupSteps({ hasNumber: true, hasLeads: false, hasCalled: false }).next?.key, 'leads');
  assert.equal(setupSteps({ hasNumber: true, hasLeads: true, hasCalled: false }).next?.key, 'call');
  assert.equal(setupSteps({ hasNumber: true, hasLeads: true, hasCalled: true }).next, null);
});
