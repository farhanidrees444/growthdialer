import test from 'node:test';
import assert from 'node:assert/strict';
import { careOf, localLift, reachOf, usageOf } from '../lib/v2/number-care.ts';

const NOW = new Date('2026-12-24T18:00:00Z');
const at = (iso) => ({ day: iso.slice(0, 10), hour: 12 });
const ME = '+15416581410';
const c = (day, up, more = {}) => ({ direction: 'outgoing', result: up ? 'connected' : 'no_answer', disposition: null, seconds: up ? 40 : 0, at: `2026-12-${day}T18:00:00Z`, from: ME, to: '+14155550123', ...more });
const many = (n, day, up) => Array.from({ length: n }, (_, i) => c(day, i < up));
const info = { today: 5, cap: 100, reported: false, since: '2026-01-01T00:00:00Z' };

test('a number is counted day by day, outgoing and incoming apart', () => {
  const [u] = usageOf([ME], [c('24', true), c('24', false), c('10', true), c('24', true, { direction: 'incoming', from: '+14155550123', to: ME })], at, NOW);
  assert.deepEqual([u.made, u.pickups, u.incoming, u.answered, u.days.length], [3, 2, 1, 1, 30]);
  assert.deepEqual(u.days.at(-1), { key: '2026-12-24', made: 2, pickups: 1 });
  assert.deepEqual([u.week, u.earlier], [{ made: 2, pickups: 1 }, { made: 1, pickups: 1 }]);
});
test('a number people stop answering is told, but only with enough calls on both sides', () => {
  const [low] = usageOf([ME], [...many(25, '23', 5), ...many(30, '08', 15)], at, NOW);
  assert.equal(careOf(low, info, NOW).level, 'watch');
  const [few] = usageOf([ME], [...many(10, '23', 1), ...many(30, '08', 15)], at, NOW);
  assert.equal(careOf(few, info, NOW).level, 'good');
});
test('spam, rest, new and unused each have their own words', () => {
  const [u] = usageOf([ME], many(30, '23', 20), at, NOW);
  assert.equal(careOf(u, { ...info, reported: true }, NOW).level, 'spam');
  assert.equal(careOf(u, { ...info, today: 100 }, NOW).level, 'rest');
  assert.equal(careOf(u, { ...info, today: 60, since: '2026-12-20T00:00:00Z' }, NOW).label, 'Too fast for a new number');
  assert.ok(careOf(u, { ...info, since: '2026-12-20T00:00:00Z' }, NOW).todo.includes('new'));
  assert.equal(careOf(usageOf([ME], [], at, NOW)[0], info, NOW).level, 'unused');
  assert.equal(careOf(usageOf([ME], many(3, '23', 1), at, NOW)[0], info, NOW).level, 'learning');
});
test('where people are is set against where our numbers are', () => {
  const r = reachOf(['+14155550123', '+14155550124', '+13105550125', '+15035550126', null], [ME], [c('24', true), c('24', false)]);
  assert.deepEqual(r.map((x) => [x.place, x.leads, x.mine, x.areaCode]), [['California', 3, null, '415'], ['Oregon', 1, ME, '503']]);
  assert.deepEqual([r[0].made, r[0].pickups], [2, 1]);
});
test('a number without a state is left out: no local number helps there', () => {
  assert.deepEqual(reachOf(['+13225550123', '+18005550123', '+14155550123', '+442079460123'], [], []).map((x) => x.place), ['California', 'United Kingdom']);
});
test('a drop that could be chance is not a warning', () => {
  const [u] = usageOf([ME], [...many(20, '23', 11), ...many(20, '08', 14)], at, NOW);
  assert.equal(careOf(u, info, NOW).level, 'good');
});
test('the gain from a local number is only said when it is sure', () => {
  assert.equal(localLift(many(30, '23', 10)), null);
  assert.deepEqual(localLift([...many(30, '23', 15), ...many(20, '23', 15).map((x) => ({ ...x, to: '+15035550126' }))]), { local: 75, other: 50 });
});
