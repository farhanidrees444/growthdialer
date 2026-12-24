import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readStatus, storeStatus } from '../lib/v2/lead-status.ts';
import { buildQueue, bestFirst, byCompany, whyCall } from '../lib/v2/queue-view.ts';
import { buildLeadCsv } from '../lib/v2/csv.ts';

/** The words the database accepts for a lead's status. */
const ALLOWED = ['new', 'queued', 'contacted', 'connected', 'meeting_booked', 'not_interested', 'do_not_call', 'callback', 'wrong_number', 'invalid_phone'];

test('every status the app can set is one the database accepts, and reads back the same', () => {
  for (const s of ['new', 'contacted', 'interested', 'callback', 'meeting_booked', 'not_interested', 'do_not_call']) {
    const stored = storeStatus(s);
    assert.ok(ALLOWED.includes(stored.status), s);
    assert.equal(readStatus(stored), s);
  }
});
test('the do-not-call mark wins over any status', () => { assert.equal(readStatus({ status: 'new', dnc: true }), 'do_not_call'); assert.equal(storeStatus('do_not_call').dnc, true); });

const now = new Date('2026-12-23T19:00:00Z');
const row = (id, more = {}) => ({ id, phone: '+14155550142', status: 'new', callback_at: null, name: null, company: null, ...more });

test('a number that cannot be dialed is kept apart, not called', () => {
  const q = buildQueue([row('a'), row('b', { phone: '555-12', status: 'invalid_phone' }), row('c', { phone: '4155550142' })], { tab: 'all', now });
  assert.deepEqual(q.ready.map((r) => r.id), ['a']);
  assert.deepEqual(q.blocked.map((r) => r.id), ['b', 'c']);
});
test('best first: interested, a real talk before, named, least tried; a hang-up earns nothing and called today goes last', () => {
  const order = bestFirst([row('tried', { tries: 3 }), row('fresh'), row('today', { status: 'interested', lastAt: '2026-12-23T15:00:00Z' }), row('hangup', { tries: 1, pickedUp: true, talk: 4, lastAt: '2026-12-20T15:00:00Z' }), row('named', { name: 'Sara' }), row('spoke', { tries: 2, pickedUp: true, talk: 80, lastAt: '2026-12-20T15:00:00Z' }), row('keen', { status: 'interested', lastAt: '2026-12-20T15:00:00Z' })], now);
  assert.deepEqual(order.map((r) => r.id), ['keen', 'spoke', 'named', 'fresh', 'hangup', 'tried', 'today']);
  assert.equal(whyCall({ status: 'interested', callbackAt: null, tries: 1, pickedUp: true }, now).label, 'Interested');
});
test('filters by what happened before, by list and by chosen leads', () => {
  const rows = [row('n', { source: 'Dentists' }), row('t', { tries: 5, source: 'Dentists' }), row('p', { tries: 5, pickedUp: true, source: 'Roofers' })];
  const ids = (o) => buildQueue(rows, { tab: 'all', now, ...o }).ready.map((r) => r.id);
  assert.deepEqual(ids({ who: 'never' }), ['n']); assert.deepEqual(ids({ who: 'tired' }), ['t']); assert.deepEqual(ids({ who: 'picked' }), ['p']);
  assert.deepEqual(ids({ list: 'Dentists' }), ['n', 't']); assert.deepEqual(ids({ only: new Set(['p']) }), ['p']);
});
test('a session never dials people who said no or wrong numbers', () => {
  const query = readFileSync(new URL('../lib/dialer/queue-query.ts', import.meta.url), 'utf8');
  for (const s of ['do_not_call', 'meeting_booked', 'not_interested', 'wrong_number', 'invalid_phone']) assert.match(query, new RegExp(`TERMINAL_STATUSES = .*"${s}"`));
  const page = readFileSync(new URL('../app/(v2)/v2/dialer/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /const onlyIds = list\.map/);
});
test('columns without a field are kept in the notes with their names', () => {
  const mapping = { phone: 0, name: 1, notes: 2, company: -1, first_name: -1, last_name: -1, title: -1, email: -1 };
  const out = buildLeadCsv([['+14155550142', 'Sara', 'Likes mornings', 'Dental', ''], ['+14155550143', 'Tom', '', '', 'Austin']], mapping, [{ index: 3, label: 'Industry' }, { index: 4, label: 'City' }]);
  assert.deepEqual(out.csv.split('\n').slice(1), ['+14155550142,Sara,Likes mornings; Industry: Dental', '+14155550143,Tom,City: Austin']);
});
test('do not call is never lifted by a bulk change, and one by one only on purpose', () => {
  const route = readFileSync(new URL('../app/api/v2/leads/route.ts', import.meta.url), 'utf8');
  assert.match(route, /if \(updates\.dnc === false\) change = change\.not\('dnc', 'is', true\)\.not\('status', 'in'/);
  assert.match(route, /updates\.dnc === false && body\.allowCalls !== true/);
});
test('several lines read a chosen list a few at a time, in its own order', () => {
  const batch = readFileSync(new URL('../lib/parallel-dial/dial-batch.ts', import.meta.url), 'utf8');
  assert.match(batch, /onlyIds: ids, excludeIds: \[\]/);
  assert.match(batch, /filter\(\(id\) => !called\.has\(id\)\)/);
});
test('people of one company come together, the rest keep their order at the end', () => {
  const order = byCompany([row('a', { company: 'Acme' }), row('x'), row('b', { company: 'Birch' }), row('c', { company: 'acme ' }), row('y')]);
  assert.deepEqual(order.map((r) => r.id), ['a', 'c', 'b', 'x', 'y']);
});
test('calling hours can be made shorter, never longer than the law allows', async () => {
  const { readHours } = await import('../lib/v2/calling-hours.ts');
  const { evaluateDial } = await import('../lib/compliance/dial-rules.ts');
  assert.deepEqual(readHours({ calling_hours: { from: 9, to: 17 } }), { from: 9, to: 17 });
  for (const bad of [null, {}, { calling_hours: { from: 6, to: 23 } }, { calling_hours: { from: 12, to: 12 } }, { calling_hours: { from: 'x', to: 17 } }]) assert.deepEqual(readHours(bad), { from: 8, to: 21 });
  const la = { tz: 'America/Los_Angeles', state: 'CA' }, evening = new Date('2026-12-24T02:00:00Z'); // 6 PM there
  assert.equal(evaluateDial({ dnc: false, area: la, now: evening }).allowed, true);
  const own = evaluateDial({ dnc: false, area: la, now: evening, window: { from: 9, to: 17 } });
  assert.equal(own.allowed, false); assert.match(own.message, /you set/);
  assert.equal(evaluateDial({ dnc: false, area: la, now: new Date('2026-12-24T06:00:00Z'), window: { from: 0, to: 24 } }).allowed, false); // 10 PM there
  assert.equal(buildQueue([row('a')], { tab: 'all', now: evening, hours: { from: 9, to: 17 } }).later.length, 1);
});
