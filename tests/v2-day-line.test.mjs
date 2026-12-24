import test from 'node:test';
import assert from 'node:assert/strict';
import { daySpan, hourTicks, markHeight, placeMarks } from '../lib/v2/day-line.ts';
import { reasonFor } from '../lib/v2/next-up.ts';
import { deskName, saidSomething } from '../lib/v2/receptionist.ts';
import { seenStatus } from '../lib/v2/lead-status.ts';
import { contactLabel } from '../lib/v2/call-view.ts';

const hourOf = (iso) => new Date(iso).getUTCHours() + new Date(iso).getUTCMinutes() / 60;
const call = (id, at, seconds = 0, kind = 'none') => ({ id, at, who: 'x', direction: 'outgoing', seconds, kind, label: 'no_answer' });

test('the line covers every call and at least six hours', () => {
  assert.deepEqual(daySpan([9.2, 11.5], null), { from: 8, to: 14 });
  assert.deepEqual(daySpan([0.5], 6), { from: 0, to: 7 });
  const late = daySpan([23.9], null); assert.equal(late.to, 24); assert.ok(late.to - late.from >= 6);
  const early = daySpan([0], null); assert.ok(early.from >= 0 && early.to - early.from >= 6);
});
test('calls in the same minute stand side by side and stay on the line', () => {
  const calls = Array.from({ length: 40 }, (_, i) => call(String(i), '2026-12-24T12:59:00Z'));
  const marks = placeMarks(calls, hourOf, { from: 7, to: 13 });
  for (let i = 1; i < marks.length; i += 1) assert.ok(marks[i].left > marks[i - 1].left);
  assert.ok(marks[0].left >= 0 && marks[39].left <= 100);
});
test('longer talks are taller, and nobody answering is the lowest', () => {
  assert.ok(markHeight({ kind: 'none', seconds: 0 }) < markHeight({ kind: 'talked', seconds: 5 }));
  assert.ok(markHeight({ kind: 'talked', seconds: 10 }) < markHeight({ kind: 'talked', seconds: 120 }));
  assert.equal(markHeight({ kind: 'talked', seconds: 9000 }), 100);
  assert.ok(hourTicks({ from: 0, to: 24 }).length <= 8);
});
test('the reason to call someone is said in plain words', () => {
  const now = new Date(2026, 11, 24, 15, 0);
  const base = { status: 'new', callbackAt: null, tries: 0, lastAt: null };
  assert.equal(reasonFor(base, now), 'Never called');
  assert.equal(reasonFor({ ...base, tries: 1 }, now), 'No answer, tried once');
  assert.equal(reasonFor({ ...base, tries: 1, pickedUp: true, talk: 95, talkAt: new Date(2026, 11, 21, 9).toISOString() }, now), 'Talked 2 min on Dec 21');
  assert.equal(reasonFor({ ...base, tries: 1, pickedUp: true, talk: 4 }, now), 'Hung up after 4 sec');
  assert.equal(reasonFor({ ...base, tries: 2, pickedUp: true, lastAt: new Date(2026, 11, 23, 9).toISOString() }, now), 'Picked up before');
  assert.match(reasonFor({ ...base, status: 'callback', callbackAt: new Date(2026, 11, 24, 14).toISOString() }, now), /^Call promised for 2:00/);
});
test('names and statuses say what is true', () => {
  assert.equal(deskName('Farhan called about: a demo. Call back: any time.'), 'Farhan');
  assert.equal(deskName('The caller called about: a demo.'), null);
  assert.equal(saidSomething('The message was cut short. The caller did not say anything.'), false);
  assert.equal(seenStatus('queued', { tries: 2, pickedUp: false }), 'tried');
  assert.equal(seenStatus('new', { tries: 1, pickedUp: true }), 'contacted');
  assert.equal(seenStatus('callback', { tries: 3, pickedUp: true }), 'callback');
  assert.equal(contactLabel({ leads: { name: 'Unknown Lead' }, direction: 'outbound', to_number: '+14155550142', from_number: null }), '+14155550142');
});
