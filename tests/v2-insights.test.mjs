import test from 'node:test';
import assert from 'node:assert/strict';
import { adviceFrom, buildInsights, change, sureGap } from '../lib/v2/insights.ts';
import { localDayHour, mergeLegs } from '../lib/v2/call-view.ts';

const toLocal = (iso) => localDayHour(iso, 'UTC');
const now = new Date('2026-12-24T12:00:00Z');
const call = (at, more = {}) => ({ direction: 'outgoing', result: 'no_answer', disposition: null, seconds: 0, from: '+15035550100', to: '+14155550142', at, ...more });
const up = (at, seconds, disposition = null, more = {}) => call(at, { result: 'connected', seconds, disposition, ...more });

test('steps to a meeting never grow, and a short yes is still a conversation', () => {
  const i = buildInsights([up('2026-12-24T09:00:00Z', 12, 'meeting_booked'), up('2026-12-24T09:10:00Z', 10), up('2026-12-24T09:20:00Z', 45), call('2026-12-24T09:30:00Z')], { days: 1, toLocal, now });
  assert.deepEqual([i.now.made, i.now.pickups, i.now.conversations, i.now.interested, i.now.meetings], [4, 3, 2, 1, 1]);
});
test('today is compared with yesterday up to this time', () => {
  const i = buildInsights([call('2026-12-24T09:00:00Z'), call('2026-12-23T18:00:00Z'), call('2026-12-23T11:00:00Z')], { days: 1, toLocal, now });
  assert.equal(i.now.made, 1); assert.equal(i.before.made, 1);
});
test('a week is compared with the week before, and has one bar a day', () => {
  const i = buildInsights([call('2026-12-24T09:00:00Z'), call('2026-12-18T09:00:00Z'), call('2026-12-17T09:00:00Z'), call('2026-12-10T09:00:00Z')], { days: 7, toLocal, now });
  assert.equal(i.now.made, 2); assert.equal(i.before.made, 1); assert.equal(i.series.length, 7); assert.equal(i.daily.length, 14);
});
test('incoming calls count for talk time but not for calls made', () => {
  const i = buildInsights([up('2026-12-24T09:00:00Z', 60, null, { direction: 'incoming' })], { days: 1, toLocal, now });
  assert.equal(i.now.made, 0); assert.equal(i.now.talkSeconds, 60); assert.equal(i.now.answered, 1); assert.equal(i.numbers.length, 0);
});
test('change needs something to compare with', () => { assert.equal(change(5, 0), null); assert.equal(change(12, 10), 20); assert.equal(change(5, 10), -50); });
test('advice stays quiet on few calls, and names the hour and the weak number on many', () => {
  assert.deepEqual(adviceFrom(buildInsights([up('2026-12-24T09:00:00Z', 90)], { days: 30, toLocal, now })), []);
  const many = [];
  for (let n = 0; n < 40; n += 1) {
    many.push(n % 2 ? up('2026-12-20T18:00:00Z', 90) : call('2026-12-20T18:00:00Z'));
    many.push(n % 10 ? call('2026-12-20T23:00:00Z', { from: '+15415550100' }) : up('2026-12-20T23:00:00Z', 90, null, { from: '+15415550100' }));
  }
  const tips = adviceFrom(buildInsights(many, { days: 30, toLocal, now }));
  assert.deepEqual(tips.map((t) => t.kind).slice(0, 2), ['hour', 'number']);
  assert.match(tips[0].text, /10 AM their time/); assert.match(tips[1].text, /541/);
});
test('merging legs stays fast on many calls', () => {
  const rows = Array.from({ length: 10000 }, (_, n) => ({ id: String(n), direction: 'outbound', status: 'completed', disposition: null, answered_at: null, duration_seconds: 0, from_number: '+1', to_number: `+1415555${n}`, created_at: new Date(now - n * 60000).toISOString() }));
  const t = Date.now(); assert.equal(mergeLegs(rows).length, 10000); assert.ok(Date.now() - t < 1500);
});
test('hours are counted on the clock of the person called, and nobody is told to call at night', () => {
  const night = Array.from({ length: 30 }, () => up('2026-12-20T09:00:00Z', 60)); // 1 AM in California
  const i = buildInsights(night, { days: 30, toLocal, now });
  assert.equal(i.best, null);
  assert.equal(i.report.grid[6][1].calls, 30); // a Sunday, 1 AM there
});
test('a small gap between two numbers is chance, and says nothing', () => {
  assert.equal(sureGap({ made: 96, pickups: 76 }, { made: 26, pickups: 18 }), false);
  assert.equal(sureGap({ made: 400, pickups: 120 }, { made: 300, pickups: 45 }), true);
  assert.equal(sureGap({ made: 0, pickups: 0 }, { made: 5, pickups: 5 }), false);
  const slice = (key, made, pickups) => ({ key, made, pickups, talkSeconds: 0, meetings: 0 });
  const zero = { made: 122, pickups: 94, conversations: 80, interested: 0, meetings: 0, talkSeconds: 0, incoming: 0, answered: 0 };
  assert.deepEqual(adviceFrom({ now: zero, best: null, numbers: [slice('+15413644605', 96, 76), slice('+15416581410', 26, 18)] }), []);
});
test('which call reaches someone stops counting once they picked up', () => {
  const to = '+14155550199';
  const i = buildInsights([up('2026-12-24T09:40:00Z', 60, null, { to }), up('2026-12-24T09:30:00Z', 60, null, { to }), up('2026-12-24T09:20:00Z', 60, null, { to }), call('2026-12-24T09:10:00Z', { to })], { days: 7, toLocal, now });
  assert.deepEqual(i.tries.slice(0, 3).map((t) => [t.made, t.pickups]), [[1, 0], [1, 1], [0, 0]]);
});
