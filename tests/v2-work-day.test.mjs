import test from 'node:test';
import assert from 'node:assert/strict';
import { midnightOf, workDay } from '../lib/v2/work-day.ts';
import { liveNow } from '../lib/v2/team-live.ts';

const H = 3600_000, M = Date.parse('2026-12-25T00:00:00Z');
const at = (...h) => h.map((x) => M + x * H);

test('a night shift is one day across midnight, and ends after a rest', () => {
  assert.deepEqual(workDay(at(-6, -4, -1, 1, 2.5), M + 3 * H, M), { from: M - 6 * H, to: M + 3 * H, night: true });
  assert.equal(workDay(at(-6, -4, -1), M + 0.5 * H, M).night, true);
  const evening = workDay(at(-6, -4, -1, 1, 2.5, 18, 19), M + 19.5 * H, M);
  assert.equal(evening.night, false); assert.ok(evening.from > M + 2.5 * H && evening.from < M + 18 * H);
});
test('a normal day stays a date, also with a long lunch', () => {
  assert.deepEqual(workDay(at(-15, -8, 9, 10, 16), M + 17 * H, M), { from: M, to: M + 17 * H, night: false });
  assert.deepEqual(workDay([], M + H, M), { from: M, to: M + H, night: false });
  assert.equal(workDay(at(...Array.from({ length: 20 }, (_, i) => i - 19)), M + 2 * H, M).night, false);
});
test('midnight is the one where the user is', () => assert.equal(midnightOf(Date.parse('2026-12-24T21:30:00Z'), 'Asia/Karachi'), Date.parse('2026-12-24T19:00:00Z')));

const row = (o) => ({ user_id: 'a', status: 'active', direction: 'outbound', answered_at: null, ended_at: null, created_at: new Date(M - 60_000).toISOString(), from_number: '+15415550100', to_number: '+14155550142', ...o });
test('says who is on the phone, and never keeps an old call alive', () => {
  const answered_at = new Date(M - 50_000).toISOString();
  assert.equal(liveNow([row({ answered_at })], M)[0].state, 'talking');
  assert.equal(liveNow([row({ answered_at, status: 'completed' })], M).length, 0);
  assert.equal(liveNow([row({ answered_at, ended_at: answered_at })], M).length, 0);
  assert.equal(liveNow([row({ status: 'ringing' }), row({ status: 'initiated', to_number: '+14155550143' })], M)[0].lines, 2);
  assert.equal(liveNow([row({ status: 'ringing', created_at: new Date(M - 200_000).toISOString() })], M).length, 0);
  const old = row({ answered_at: new Date(M - 40 * 60_000).toISOString(), created_at: new Date(M - 41 * 60_000).toISOString() });
  assert.equal(liveNow([row({ status: 'completed', ended_at: answered_at }), old], M).length, 0);
  assert.equal(liveNow([row({ status: 'missed', direction: 'inbound', ended_at: answered_at }), old], M)[0].state, 'talking');
});
