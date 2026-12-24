import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarFile, pickedTime, theirTime } from '../lib/v2/when.ts';
import { todayList } from '../lib/v2/home-view.ts';

test('a time is shown on their clock too, and left out when it is the same clock or unknown', () => {
  const at = new Date('2026-12-28T17:00:00Z');
  assert.match(theirTime(at, 'America/New_York', 'Asia/Karachi'), /^Mon, Dec 28.*12:00.PM$/);
  assert.equal(theirTime(at, 'America/Toronto', 'America/New_York'), '');
  assert.equal(theirTime(at, null, 'Asia/Karachi'), '');
});
test('an empty or broken field is no time', () => { assert.equal(pickedTime(''), null); assert.equal(pickedTime('soon'), null); });
test('the calendar file is half an hour long and cannot be broken by a name', () => {
  const f = calendarFile({ id: 'x', at: new Date('2026-12-28T17:00:00Z'), who: 'Ann, Co\nEND:VEVENT', number: '+12076068203' }, new Date('2026-12-25T00:00:00Z'));
  assert.match(f, /DTSTART:20261228T170000Z\r\nDTEND:20261228T173000Z/);
  assert.match(f, /SUMMARY:Meeting with Ann\\, Co END:VEVENT\r\n/);
});
test('a meeting stands first on Home', () => {
  const list = todayList({ waiting: [{ id: '2', contact: 'S', type: 'Message', at: 'b' }], callbacks: [], meetings: [{ id: 'L', name: 'Ann', company: null, due: 'c' }], texts: [] });
  assert.deepEqual(list.map((x) => x.kind), ['meeting', 'message']);
});
