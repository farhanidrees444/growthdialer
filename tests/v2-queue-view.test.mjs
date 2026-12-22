import test from 'node:test';
import assert from 'node:assert/strict';
import { phoneInfo, insideCallingHours, timeThere } from '../lib/v2/phone-info.ts';
import { buildQueue } from '../lib/v2/queue-view.ts';

test('a number gives its country, its style and its place', () => {
  assert.deepEqual(phoneInfo('+14155550142'), { country: 'US', text: '(415) 555-0142', place: 'California', area: 'US-CA', timeZone: 'America/Los_Angeles' });
  assert.equal(phoneInfo('+14165550171').country, 'CA');
  assert.equal(phoneInfo('+14165550171').place, 'Ontario');
  const uk = phoneInfo('+442079460184');
  assert.equal(uk.country, 'GB');
  assert.equal(uk.text, '+44 20 7946 0184');
  assert.equal(uk.timeZone, 'Europe/London');
  assert.equal(phoneInfo('+923001234567').country, 'PK');
});

test('something that is not a number is shown as it is', () => {
  assert.equal(phoneInfo('Hidden number').text, 'Hidden number');
  assert.equal(phoneInfo(null).country, null);
});

test('calling hours follow the clock where the person is', () => {
  const now = new Date('2026-12-23T17:24:00Z');
  assert.equal(timeThere('America/Los_Angeles', now), '9:24 AM');
  assert.equal(insideCallingHours('Pacific/Honolulu', now), false);
  assert.equal(insideCallingHours('America/New_York', now), true);
  assert.equal(insideCallingHours(null, now), true);
});

const row = (id, phone, status = 'new', callback_at = null, name = null) => ({ id, phone, status, callback_at, name, company: null });

test('the queue puts due call backs first and holds people outside calling hours', () => {
  const now = new Date('2026-12-23T17:24:00Z');
  const q = buildQueue([
    row('ready', '+14155550142'), row('hawaii', '+18085550151', 'queued'), row('due2', '+12075550164', 'callback', '2026-12-23T17:00:00Z'),
    row('due1', '+12075550165', 'callback', '2026-12-22T17:00:00Z'), row('booked', '+12075550166', 'callback', '2026-12-24T17:00:00Z'),
    row('dnc', '+14155550143', 'do_not_call'), row('nophone', null), row('tried', '+14155550144', 'contacted'),
  ], { tab: 'all', now });
  assert.deepEqual(q.due.map((r) => r.id), ['due1', 'due2']);
  assert.deepEqual(q.ready.map((r) => r.id), ['ready', 'tried']);
  assert.deepEqual(q.later.map((r) => r.id), ['hawaii']);
  assert.deepEqual(q.booked.map((r) => r.id), ['booked']);
  assert.deepEqual(q.counts, { all: 6, callbacks: 3, new: 2, tried: 1 });
});

test('filters narrow by place, by name and by words', () => {
  const rows = [row('a', '+14155550142', 'new', null, 'Dana'), row('b', '+12075550164')];
  assert.deepEqual(buildQueue(rows, { tab: 'all', area: 'US-ME' }).counts.all, 1);
  assert.deepEqual(buildQueue(rows, { tab: 'all', named: true }).counts.all, 1);
  assert.deepEqual(buildQueue(rows, { tab: 'all', q: 'maine' }).counts.all, 1);
  assert.deepEqual(buildQueue(rows, { tab: 'all', q: '415555' }).counts.all, 1);
});
