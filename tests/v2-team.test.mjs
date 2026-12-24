import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanEmail, inTheirTime, joinProblem, mayChange, mayInvite, numbersOf } from '../lib/v2/team.ts';
import { safeReturnPath } from '../lib/auth/return-path.ts';

const NOW = new Date('2026-12-24T10:00:00Z');
const invite = { status: 'invited', expiresAt: '2026-12-30T00:00:00Z', email: 'Sara@acme.com', ownerId: 'owner' };
const sara = { id: 'sara', email: 'sara@acme.com', confirmed: true, people: 0, ownerId: null };

test('only the owner makes managers, and nobody touches the owner', () => {
  assert.equal(mayInvite('owner', 'manager'), true); assert.equal(mayInvite('manager', 'manager'), false);
  assert.equal(mayInvite('manager', 'rep'), true); assert.equal(mayInvite('rep', 'rep'), false);
  assert.equal(mayChange('manager', 'owner'), false); assert.equal(mayChange('owner', 'owner'), false);
  assert.equal(mayChange('manager', 'manager'), false); assert.equal(mayChange('manager', 'rep'), true); assert.equal(mayChange('rep', 'rep'), false);
});
test('an invitation works once, in time, and only for the invited, confirmed address', () => {
  assert.equal(joinProblem(invite, sara, NOW, true), null);
  assert.equal(joinProblem({ ...invite, status: 'active' }, sara, NOW, true), 'gone');
  assert.equal(joinProblem({ ...invite, expiresAt: '2026-12-24T09:59:00Z' }, sara, NOW, true), 'ended');
  assert.equal(joinProblem({ ...invite, expiresAt: null }, sara, NOW, true), 'ended');
  assert.equal(joinProblem(invite, { ...sara, email: 'eve@evil.com' }, NOW, true), 'other_email');
  assert.equal(joinProblem(invite, { ...sara, confirmed: false }, NOW, true), 'unproved');
  assert.equal(joinProblem(invite, { ...sara, ownerId: 'someone' }, NOW, true), 'in_team');
  assert.equal(joinProblem(invite, { ...sara, people: 2 }, NOW, true), 'has_team');
  assert.equal(joinProblem(invite, sara, NOW, false), 'full');
  assert.equal(joinProblem({ ...invite, ownerId: 'sara' }, sara, NOW, true), 'own');
});
test('what a rep did before joining or after leaving stays private', () => {
  const rep = { role: 'rep', joinedAt: '2026-12-20T08:00:00+00:00', leftAt: '2026-12-22T08:00:00+00:00' };
  assert.equal(inTheirTime(rep, '2026-12-19T23:00:00.000Z'), false);
  assert.equal(inTheirTime(rep, '2026-12-20T08:00:00.000Z'), true);
  assert.equal(inTheirTime(rep, '2026-12-22T08:00:01.000Z'), false);
  assert.equal(inTheirTime({ role: 'rep', joinedAt: null, leftAt: null }, '2026-12-22T08:00:01.000Z'), false);
  assert.equal(inTheirTime({ role: 'owner', joinedAt: null, leftAt: null }, '2020-01-01T00:00:00.000Z'), true);
});
test('each person gets their own numbers, also when they made no calls', () => {
  const at = (iso) => ({ day: iso.slice(0, 10), hour: Number(iso.slice(11, 13)) });
  const c = (by, day, more = {}) => ({ by, direction: 'outgoing', result: 'connected', disposition: null, seconds: 60, at: `2026-12-${day}T09:00:00Z`, ...more });
  const [a, b, z] = numbersOf(['a', 'b', 'z'], [c('a', '24', { disposition: 'meeting_booked' }), c('a', '23'), c('b', '16'), c('x', '24')], 7, at, NOW);
  assert.deepEqual([a.now.made, a.now.meetings, a.before.made, a.lastCallAt], [2, 1, 0, '2026-12-24T09:00:00Z']);
  assert.deepEqual([b.now.made, b.before.made], [0, 1]);
  assert.deepEqual([z.now.made, z.lastCallAt], [0, null]);
});
test('email addresses are read carefully', () => {
  assert.equal(cleanEmail('  Sara@Acme.com '), 'sara@acme.com');
  for (const bad of ['sara', 'a@b', 'a b@c.com', 'x@y.com,z@y.com', '<a@b.com>', null, 5]) assert.equal(cleanEmail(bad), null);
});
test('an invitation link survives signing in, and nothing else does', () => {
  const token = 'a'.repeat(64);
  assert.equal(safeReturnPath(`/join/${token}`), `/join/${token}`);
  assert.equal(safeReturnPath(`/join/${token}//evil.com`), '/dashboard');
  assert.equal(safeReturnPath('//evil.com'), '/dashboard');
});
