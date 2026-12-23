import test from 'node:test';
import assert from 'node:assert/strict';
import { todayHeadline, todayList, setupSteps, hourName } from '../lib/v2/home-view.ts';

const day = (calls, connected, bestHour = 10) => ({
  calls, outgoing: calls, incoming: 0, connected, connectRate: 0, talkSeconds: 0, avgTalkSeconds: 0, meetings: 0, positive: 0,
  byHour: Array.from({ length: 24 }, (_, hour) => ({ hour, calls: hour === bestHour ? calls : 0, connected: hour === bestHour ? connected : 0 })),
});

test('the headline says who needs you, then what today brought', () => {
  assert.deepEqual(todayHeadline(0, day(0, 0)), ['You are all caught up.', 'No calls yet today.']);
  assert.deepEqual(todayHeadline(1, day(12, 0)), ['1 person needs you.', '12 calls today, nobody picked up yet.']);
  assert.deepEqual(todayHeadline(3, day(40, 5)), ['3 people need you.', '40 calls today, 5 conversations.']);
  assert.equal(todayHeadline(0, { ...day(1, 1), meetings: 1 })[1], '1 call today, 1 conversation, 1 meeting booked.');
  assert.equal(hourName(0), '12 am');
});

test('today is ordered: messages, promised calls, missed calls, new texts', () => {
  const list = todayList({
    waiting: [
      { id: '1', contact: '+14155550129', type: 'Missed call', at: 'a', number: '+14155550129' },
      { id: '2', contact: 'Sofia', type: 'Message', note: 'Sofia called about a quote.', at: 'b', number: '+14155550118' },
      { id: '3', contact: 'Hidden number', type: 'Voicemail', at: 'c' },
    ],
    callbacks: [{ id: 'L1', name: 'Maya', company: 'Harbor Dental', due: 'd' }],
    texts: [{ number: '+15515550100', body: 'Yes please', at: 'e', unread: 2 }, { number: '+15515550101', body: 'ok', at: 'f', unread: 0 }],
  });
  assert.deepEqual(list.map((x) => x.kind), ['message', 'callback', 'missed', 'voicemail', 'text']);
  assert.equal(list[0].note, 'Sofia called about a quote.');
  assert.equal(list[1].leadId, 'L1');
  assert.equal(list[3].number, null);
  assert.equal(list[4].unread, 2);
});

test('the checklist names the next step and ends when all three are done', () => {
  assert.equal(setupSteps({ hasNumber: false, hasLeads: false, hasCalled: false }).next?.key, 'number');
  assert.equal(setupSteps({ hasNumber: true, hasLeads: false, hasCalled: false }).next?.key, 'leads');
  assert.equal(setupSteps({ hasNumber: true, hasLeads: true, hasCalled: false }).next?.key, 'call');
  assert.equal(setupSteps({ hasNumber: true, hasLeads: true, hasCalled: true }).next, null);
});
