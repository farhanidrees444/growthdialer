import test from 'node:test';
import assert from 'node:assert/strict';
import { ruleMessage, stopWord, textThreads, textingRule, withStopLine } from '../lib/v2/texting-rules.ts';

const US = '+14155550100', US2 = '+12125550100', CA = '+14165550100', CA2 = '+16045550100', UK = '+447400123456';

test('US numbers need the registration, Canada to Canada does not, other countries wait', () => {
  assert.deepEqual(textingRule(US, US2, false), { allowed: false, why: 'needs_registration' });
  assert.deepEqual(textingRule(US, US2, true), { allowed: true });
  assert.deepEqual(textingRule(CA, US, false), { allowed: false, why: 'needs_registration' });
  assert.deepEqual(textingRule(CA, CA2, false), { allowed: true });
  assert.deepEqual(textingRule(UK, UK, true), { allowed: false, why: 'not_available' });
  assert.deepEqual(textingRule('123', CA, true), { allowed: false, why: 'bad_number' });
  assert.doesNotMatch(ruleMessage(textingRule(US, US2, false)), /10DLC|A2P|Telnyx/i);
});

test('stop and start words, and the stop line on the first text only', () => {
  assert.equal(stopWord(' stop. '), 'stop');
  assert.equal(stopWord('Unsubscribe'), 'stop');
  assert.equal(stopWord('start'), 'start');
  assert.equal(stopWord('please stop calling me'), null);
  assert.equal(withStopLine('Hi Dev', true), 'Hi Dev\nReply STOP to opt out.');
  assert.equal(withStopLine('Hi Dev', false), 'Hi Dev');
  assert.equal(withStopLine('Reply STOP to end', true), 'Reply STOP to end');
});

test('one thread per person, with unread counts', () => {
  const row = (their_number, direction, read_at, created_at) => ({ id: created_at, direction, our_number: CA, their_number, body: 'x', status: 'sent', fail_reason: null, read_at, created_at });
  const threads = textThreads([row(CA2, 'incoming', null, '3'), row(US, 'outgoing', null, '2'), row(CA2, 'incoming', null, '1')]);
  assert.equal(threads.length, 2);
  assert.deepEqual([threads[0].number, threads[0].unread, threads[0].count, threads[0].last.created_at], [CA2, 2, 2, '3']);
  assert.equal(threads[1].unread, 0);
});

test('the menu badge and the Dialer hand-over are wired to texts', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.match(read('../app/api/v2/inbox-count/route.ts'), /found\.list\.length \+ \(count \?\? 0\)/);
  assert.match(read('../app/(v2)/v2/dialer/page.tsx'), /gd_v2_text_number/);
  assert.match(read('../app/(v2)/v2/inbox/page.tsx'), /gd_v2_text_number/);
});

test('one honest reason to call, or none', async () => {
  const { whyCall } = await import('../lib/v2/queue-view.ts');
  const now = new Date('2026-12-24T10:00:00Z');
  const base = { status: 'new', callbackAt: null, tries: 0, pickedUp: false };
  assert.deepEqual(whyCall({ ...base, status: 'callback', callbackAt: '2026-12-24T09:00:00Z', pickedUp: true }, now), { label: 'Call back due', tone: 'violet' });
  assert.deepEqual(whyCall({ ...base, tries: 3, pickedUp: true }, now), { label: 'Picked up before', tone: 'green' });
  assert.equal(whyCall(base, now), null);
  assert.deepEqual(whyCall({ ...base, tries: 5 }, now), { label: '5 tries, no pickup', tone: 'amber' });
  assert.equal(whyCall({ ...base, tries: 2 }, now), null);
  assert.equal(whyCall({ ...base, status: 'callback', callbackAt: '2026-12-25T09:00:00Z', tries: 2 }, now), null);
});
