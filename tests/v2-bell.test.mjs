import test from 'node:test';
import assert from 'node:assert/strict';
import { countNew, newestFirst, tasksFrom } from '../lib/v2/bell.ts';
import { openTalks } from '../lib/v2/open-talks.ts';

const NOW = new Date('2026-12-24T10:00:00Z');
const input = {
  setup: [{ key: 'number', title: 'Get a phone number', text: '', href: '/v2/numbers', done: true }],
  callbacks: [{ id: 'l1', name: 'Maya', number: '+1207', due: '2026-12-24T09:00:00Z' }, { id: 'l2', name: 'Priya', number: '+1916', due: '2026-12-24T15:00:00Z' }],
  callers: [{ id: 'c1', contact: 'Maya', via: 'voicemail', note: null, number: '+1207', at: '2026-12-24T08:00:00Z' }, { id: 'c2', contact: 'Hidden number', via: 'message', note: 'Wants a price', number: null, at: '2026-12-24T07:00:00Z' }],
  texts: [{ number: '+1415', name: null, body: 'Yes', at: '2026-12-24T09:30:00Z' }],
  results: [{ id: 'r1', contact: '+1415', number: '+1415', seconds: 60, at: '2026-12-24T09:20:00Z' }, { id: 'r2', contact: 'Cody', number: '+1409', seconds: 33, at: '2026-12-24T09:10:00Z' }],
};
test('to-do is in the order to do it, and nobody is in it twice', () => {
  const list = tasksFrom(input, NOW);
  assert.deepEqual(list.map((t) => t.key), ['ll1', 'll2', 'cc2', 't+1415', 'rr2']);
  assert.deepEqual([list[0].late, list[1].late], [true, false]);
});
test('getting ready comes first, and only what is left', () => {
  const setup = [{ key: 'number', title: 'Get a phone number', text: '', href: '/v2/numbers', done: true }, { key: 'leads', title: 'Add people', text: '', href: '/v2/leads/import', done: false }];
  assert.deepEqual(tasksFrom({ ...input, setup }, NOW).slice(0, 2).map((t) => t.kind), ['setup', 'callback']);
});
test('new means after the bell was last opened', () => {
  const events = [{ key: 'a', at: '2026-12-24T09:00:00Z' }, { key: 'b', at: '2026-12-24T09:30:00Z' }];
  assert.equal(countNew(events, new Date('2026-12-24T09:10:00Z').getTime()), 1);
  assert.deepEqual(newestFirst(events).map((e) => e.key), ['b', 'a']);
});
test('a talk is open until any later call with that person has a result', () => {
  const row = (id, more) => ({ id, direction: 'outbound', status: 'completed', disposition: null, answered_at: 'x', duration_seconds: 60, from_number: '+1', to_number: '+1409', created_at: '2026-12-24T09:00:00Z', ...more });
  assert.deepEqual(openTalks([row('a', {}), row('b', { to_number: '+1500', duration_seconds: 5 })], NOW).map((t) => t.id), ['a']);
  assert.deepEqual(openTalks([row('new', { disposition: 'interested' }), row('old', { created_at: '2026-12-24T08:00:00Z' })], NOW), []);
  assert.deepEqual(openTalks([row('a', { created_at: '2026-12-20T08:00:00Z' })], NOW), []);
});
