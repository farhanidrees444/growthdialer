import test from 'node:test';
import assert from 'node:assert/strict';
const { trialOf, trialStop, TRIAL_MINUTES } = await import('../lib/v2/trial.ts');

const day = 86_400_000;
const born = '2026-12-20T00:00:00.000Z';
const at = (d) => Date.parse(born) + d * day;

test('a new account calls for a week', () => {
  const t = trialOf(born, 0, at(2.5));
  assert.equal(t.over, false); assert.equal(t.daysLeft, 5); assert.equal(t.endsAt, '2026-12-27T00:00:00.000Z');
});
test('the trial ends after the week or when the minutes are used', () => {
  assert.deepEqual([trialOf(born, 0, at(7)).over, trialOf(born, 0, at(7)).why], [true, 'days']);
  assert.equal(trialOf(born, 0, at(6.99)).over, false);
  const used = trialOf(born, TRIAL_MINUTES * 60, at(1));
  assert.deepEqual([used.over, used.why, used.usedMinutes], [true, 'minutes', TRIAL_MINUTES]);
  assert.equal(trialOf(born, TRIAL_MINUTES * 60 - 61, at(1)).over, false);
});
test('a plan that ended is not called a trial', () => {
  const t = trialOf(born, 0, at(1), true);
  assert.equal(t.over, true); assert.match(trialStop(t), /plan has ended/);
  assert.match(trialStop(trialOf(born, 99999, at(1))), /trial minutes are used/);
  assert.match(trialStop(trialOf(born, 0, at(9))), /trial has ended/);
});
test('people who signed up before the trial opened get their full week', async () => {
  const { trialStart, TRIAL_OPENED } = await import('../lib/v2/trial.ts');
  assert.equal(trialStart('2026-11-05T18:41:00Z'), TRIAL_OPENED);
  assert.equal(trialStart('2026-12-30T10:00:00Z'), '2026-12-30T10:00:00Z');
  assert.equal(trialOf(trialStart('2026-11-05T18:41:00Z'), 0, Date.parse('2026-12-26T00:00:00Z')).daysLeft, 6);
  assert.equal(trialOf(TRIAL_OPENED, 0, Date.parse(TRIAL_OPENED) - 3600_000).daysLeft, 7);
});
