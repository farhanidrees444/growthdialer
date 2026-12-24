import test from 'node:test';
import assert from 'node:assert/strict';
import { comesBack, leaveOut, neverPlaced, noRoom } from '../lib/v2/round.ts';
import { silentLegs } from '../lib/v2/silent-legs.ts';
import { pickupTime, waited, inSeconds } from '../lib/v2/pickup-time.ts';
import { readLeft, writeLeft } from '../lib/v2/left-list.ts';
import { isOnlyThem } from '../lib/v2/skip-reason.ts';

const leg = (lead_id, status, telnyx_call_id = 'v3:x') => ({ lead_id, status, telnyx_call_id });

test('a call that never went out is tried again at once, but not forever', () => {
  const full = leg('a', 'failed', null);
  assert.equal(neverPlaced(full), true);
  assert.equal(neverPlaced(leg('a', 'failed')), false);
  assert.deepEqual(leaveOut([full, leg('b', 'no_answer')], false), ['b']);
  assert.deepEqual(leaveOut([full, full], false), ['a']);
});
test('a phone we stopped is called once more, after everyone else', () => {
  const legs = [leg('a', 'connected'), leg('b', 'canceled'), leg('c', 'voicemail')];
  assert.deepEqual(leaveOut(legs, false), ['a', 'b', 'c']);
  assert.deepEqual(leaveOut(legs, true), ['a', 'c']);
  assert.deepEqual([...comesBack(legs)], ['b']);
  assert.deepEqual([...comesBack([...legs, leg('b', 'canceled')])], []);
  assert.deepEqual([...comesBack([...legs, leg('b', 'ringing')])], []);
});
test('only a full line counts as full', () => {
  assert.equal(noRoom(403, 'User channel limit exceeded D1'), true);
  assert.equal(noRoom(429, ''), true);
  assert.equal(noRoom(403, 'number not allowed'), false);
  assert.equal(noRoom(422, 'invalid number'), false);
});
test('a line nobody reports about is found; one on the user\'s line never is', () => {
  const at = (s) => new Date(s * 1000).toISOString();
  const l = (id, status, made, more = {}) => ({ id, status, is_winner: false, telnyx_call_id: id, created_at: at(made), updated_at: at(made), ...more });
  const legs = [l('old', 'ringing', 0), l('new', 'ringing', 40), l('talk', 'answered', 0, { is_winner: true }), l('unclear', 'answered', 0), l('just', 'answered', 0, { updated_at: at(50) }), l('over', 'no_answer', 0), l('next', 'answered', 0, { hangup_cause: 'person_waits' })];
  assert.deepEqual(silentLegs(legs, 70_000).map((x) => x.id), ['old', 'unclear']);
  assert.equal(silentLegs(legs, 310_000).some((x) => x.id === 'next'), true);
});
test('the wait after a pickup', () => {
  assert.equal(waited('2026-12-24T10:00:00.000Z', Date.parse('2026-12-24T10:00:00.840Z')), 840);
  assert.equal(waited('2026-12-24T10:00:01.000Z', Date.parse('2026-12-24T10:00:00.900Z')), 0);
  assert.equal(waited('2026-12-24T10:00:00.000Z', Date.parse('2026-12-24T10:05:00.000Z')), null);
  assert.equal(waited(null, 5), null);
  assert.deepEqual(pickupTime([900, 500, 700, 600, 800, 1000, 1100, 1200, 1300, 9000]), { calls: 10, half: 900, most: 1300 });
  assert.equal(pickupTime([]), null);
  assert.equal(inSeconds(840), '0.8 seconds');
});
test('a list left in the middle is only for the one who was dialing, and only today', () => {
  const raw = writeLeft({ queue: [{ id: 'a' }, { id: 'b' }], next: 1 }, 'me', 1000);
  assert.deepEqual(readLeft(raw, 'me', 2000), { queue: [{ id: 'a' }, { id: 'b' }], next: 1 });
  assert.equal(readLeft(raw, 'someone', 2000), null);
  assert.equal(readLeft(raw, 'me', 1000 + 13 * 3600_000), null);
  assert.equal(readLeft('{broken', 'me', 1), null);
  assert.equal(readLeft(raw, 'me', 500), null);
  assert.equal(readLeft(writeLeft({ queue: [{ id: 'a' }, null], next: 0 }, 'me', 1), 'me', 2), null);
  assert.equal(readLeft(writeLeft({ queue: [{ id: 'a' }, { id: 'b' }], next: 0.5 }, 'me', 1), 'me', 2), null);
  assert.equal(readLeft(writeLeft({ queue: [{ id: 'a' }], next: 1 }, 'me', 1), 'me', 2), null);
});
test('a list goes on past one person, but stops for a limit that concerns everyone', () => {
  for (const r of ['dnc', 'calling_hours', 'sample', 'own_number', 'bad_number']) assert.equal(isOnlyThem(r), true);
  for (const r of ['caller_id_cap', undefined, null, 'BILLING_BLOCKED']) assert.equal(isOnlyThem(r), false);
});
