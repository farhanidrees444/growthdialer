import test from 'node:test';
import assert from 'node:assert/strict';
import { coverStop } from '../lib/v2/wallet.ts';
import { TRIAL_CALL_SECONDS, trialCallSeconds } from '../lib/v2/trial.ts';

const base = { country: 'US', trial: false, usedSeconds: 0, includedMinutes: 2000, balance: 0 };
test('the plan pays for the US and Canada until its minutes are used', () => {
  assert.equal(coverStop(base), null);
  assert.equal(coverStop({ ...base, country: 'CA', usedSeconds: 2000 * 60 - 1 }), null);
  assert.match(coverStop({ ...base, usedSeconds: 2000 * 60 }), /2,000 minutes .* Add funds/);
  assert.equal(coverStop({ ...base, usedSeconds: 2000 * 60, balance: 0.5 }), null);
});
test('other countries need money in the balance', () => {
  assert.match(coverStop({ ...base, country: 'GB' }), /balance, and it is empty/);
  assert.match(coverStop({ ...base, country: 'GB', balance: -0.2 }), /empty/);
  assert.equal(coverStop({ ...base, country: 'GB', balance: 5 }), null);
});
test('a number of no known country is never called, and a trial stays at home', () => {
  assert.ok(coverStop({ ...base, country: null, balance: 50 }));
  assert.match(coverStop({ ...base, trial: true, country: 'GB', balance: 50 }), /choose a plan/);
  assert.equal(coverStop({ ...base, trial: true, includedMinutes: 50 }), null);
});
test('a trial call lasts seven minutes, or what is left', () => {
  assert.equal(trialCallSeconds({ usedMinutes: 0, minutes: 50 }), TRIAL_CALL_SECONDS);
  assert.equal(trialCallSeconds({ usedMinutes: 47, minutes: 50 }), 180);
  assert.equal(trialCallSeconds({ usedMinutes: 50, minutes: 50 }), 60);
});
