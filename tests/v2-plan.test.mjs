import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, OPEN, FEATURES, allows, limitsOf, planWith, plansWith, isPlan } from '../lib/v2/plan.ts';

test('each plan opens what was agreed', () => {
  assert.deepEqual([LIMITS.starter.lines, LIMITS.growth.lines, LIMITS.pro.lines], [1, 1, 5]);
  assert.deepEqual([LIMITS.starter.numbers, LIMITS.growth.numbers, LIMITS.pro.numbers], [1, 3, 5]);
  assert.deepEqual([LIMITS.starter.transcripts, LIMITS.growth.transcripts, LIMITS.pro.transcripts], [false, true, true]);
  assert.deepEqual([LIMITS.starter.receptionistMinutes, LIMITS.growth.receptionistMinutes, LIMITS.pro.receptionistMinutes], [0, 60, 200]);
});

test('the parallel dialer is on Pro only', () => {
  assert.equal(allows(LIMITS.starter, 'parallel'), false);
  assert.equal(allows(LIMITS.growth, 'parallel'), false);
  assert.equal(allows(LIMITS.pro, 'parallel'), true);
  assert.equal(planWith('parallel'), 'pro');
  assert.equal(plansWith('parallel'), 'Pro');
});

test('transcripts and the receptionist start on Growth', () => {
  assert.equal(planWith('transcripts'), 'growth');
  assert.equal(plansWith('receptionist'), 'Growth and Pro');
  assert.equal(allows(LIMITS.starter, 'receptionist'), false);
});

test('the trial and unknown plans are open, a known plan is not widened', () => {
  assert.equal(limitsOf('trial'), OPEN);
  assert.equal(limitsOf(null), OPEN);
  assert.equal(limitsOf('starter'), LIMITS.starter);
  assert.equal(isPlan('enterprise'), false);
});

test('the lists on the Billing page match the limits', () => {
  assert.ok(FEATURES.starter.some((f) => f.startsWith('1 phone number')));
  assert.ok(FEATURES.growth.some((f) => f.includes('60 minutes')));
  assert.ok(FEATURES.pro.some((f) => f.includes('up to 5')));
  assert.equal(FEATURES.starter.some((f) => /parallel|receptionist|transcript/i.test(f)), false);
});
